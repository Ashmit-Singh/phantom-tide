import { useEffect, useEffectEvent, useRef } from "react"
import type { FeatureCollection, Point } from "geojson"
import type { Map as MapboxMap } from "mapbox-gl"
import * as Sentry from "@sentry/react"
import { MAP_SOURCE_IDS } from "@/components/map/map-config"
import { isDemoTenant, isOperationalTenant, feedLossTimeoutMs } from "@/config/runtime"
import { createFeedLossController } from "@/data/feed-loss-state"
import { setClusterMode, setGeoJSONSourceData } from "@/lib/map-runtime"
import { buildGeoJSON, normaliseIncomingVessel } from "@/lib/map-geojson"
import { DarkDetector } from "@/services/dark-detector"
import { useAlertStore } from "@/stores/alert-store"
import { useVesselStore } from "@/stores/vessel-store"
import { useRiskEngine } from "@/hooks/use-risk-engine"
import type { Vessel, VesselPosition } from "@/types/vessel"

interface VesselSocketPayload {
  vessels: VesselPosition[]
  timestamp: number
}

interface PendingUpdate {
  vessels: Vessel[]
  timestamp: number
  geojson: FeatureCollection<Point>
}

const UPDATE_INTERVAL_MS = 1_000
const INITIAL_RECONNECT_DELAY_MS = 1_000
const MAX_RECONNECT_DELAY_MS = 30_000
const WS_URL = import.meta.env.VITE_WS_URL as string | undefined

function markMeasure(name: string, callback: () => void) {
  if (!import.meta.env.DEV) {
    callback()
    return
  }

  const start = `${name}-start`
  const end = `${name}-end`
  performance.mark(start)
  callback()
  performance.mark(end)
  performance.measure(name, start, end)
}

function normalisePayload(payload: VesselSocketPayload) {
  return payload.vessels
    .map((position) => normaliseIncomingVessel(position, payload.timestamp))
    .filter((vessel): vessel is Vessel => vessel !== null)
}

function buildSimulationPayload(vessels: Vessel[]) {
  return {
    vessels: vessels.map((vessel) => ({
      mmsi: vessel.mmsi,
      name: vessel.name,
      imo: vessel.imo,
      callSign: vessel.callSign,
      vesselType: vessel.vesselType,
      flag: vessel.flag,
      position: vessel.position,
      course: vessel.course,
      heading: vessel.heading,
      speed: vessel.speed,
      destination: vessel.destination,
      eta: vessel.eta,
      lastSeen: vessel.lastSeen,
      status: vessel.aisStatus,
      anomalyScore: vessel.anomalyScore,
      threatScore: vessel.threatScore,
    })),
    timestamp: Date.now(),
  } satisfies VesselSocketPayload
}

/** Connects the live vessel stream, debounces GeoJSON writes, updates Zustand, and keeps alerts in sync. */
export function useVesselWebSocket(map: MapboxMap | null, enabled = true) {
  const socketRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<number | null>(null)
  const flushTimeoutRef = useRef<number | null>(null)
  const pendingUpdateRef = useRef<PendingUpdate | null>(null)
  const latestUpdateRef = useRef<PendingUpdate | null>(null)
  const reconnectDelayRef = useRef(INITIAL_RECONNECT_DELAY_MS)
  const lastFlushRef = useRef(0)
  const manualCloseRef = useRef(false)
  const simulationRef = useRef<{ stop(): void } | null>(null)
  const clusterModeRef = useRef(false)
  const pushAlert = useAlertStore((state) => state.pushAlert)
  const feedLossControllerRef = useRef(
    createFeedLossController(feedLossTimeoutMs, () => {
      const store = useVesselStore.getState()
      store.setWsStatus("degraded")
      store.setDataStale(true)
      pushAlert({
        vesselMmsi: "SYSTEM",
        vesselName: "Authoritative Feed",
        category: "FEED_LOSS",
        severity: "CRITICAL",
        message: "Authoritative feed lost. Alert generation is halted until connectivity is restored.",
        threatScoreAtTime: 100,
        location: [0, 0],
      })
    }),
  )

  const { processFleet } = useRiskEngine()

  const clearReconnectTimer = useEffectEvent(() => {
    if (reconnectTimeoutRef.current !== null) {
      window.clearTimeout(reconnectTimeoutRef.current)
      reconnectTimeoutRef.current = null
    }
  })

  const stopSimulation = useEffectEvent(() => {
    simulationRef.current?.stop()
    simulationRef.current = null
  })

  const emitThreatAlerts = useEffectEvent((vessels: Vessel[]) => {
    DarkDetector.processVessels(vessels, (updatedVessel) => {
      const store = useVesselStore.getState()
      store.upsertVessel(updatedVessel)
      pushAlert({
        vesselMmsi: updatedVessel.mmsi,
        vesselName: updatedVessel.name,
        category: updatedVessel.aisStatus === "dark" ? "DARK_VESSEL" : "ANOMALY",
        severity: updatedVessel.threatLevel,
        message:
          updatedVessel.aisStatus === "dark"
            ? `Vessel lost AIS signal near a monitored route. Threat score elevated to ${Math.round(updatedVessel.threatScore)}.`
            : "Vessel has re-emerged on AIS. Track continuity restored.",
        threatScoreAtTime: updatedVessel.threatScore,
        location: updatedVessel.position,
      })
    })
  })

  const flushPendingUpdate = useEffectEvent(() => {
    const pendingUpdate = pendingUpdateRef.current
    if (!pendingUpdate) {
      return
    }

    pendingUpdateRef.current = null
    latestUpdateRef.current = null
    lastFlushRef.current = Date.now()

    markMeasure("sentinel-vessel-update", () => {
      setGeoJSONSourceData(map, MAP_SOURCE_IDS.vessels, pendingUpdate.geojson)
      setGeoJSONSourceData(map, MAP_SOURCE_IDS.vesselClusters, pendingUpdate.geojson)

      const shouldCluster = pendingUpdate.vessels.length > 300
      if (clusterModeRef.current !== shouldCluster) {
        clusterModeRef.current = shouldCluster
        setClusterMode(map, shouldCluster)
      }

      const store = useVesselStore.getState()
      store.setVessels(pendingUpdate.vessels, pendingUpdate.timestamp)
      store.setWsStatus("connected")
      store.setDataStale(false)
      feedLossControllerRef.current.onConnected()

      emitThreatAlerts(pendingUpdate.vessels)
    })
  })

  const scheduleFlush = useEffectEvent((update: PendingUpdate) => {
    if (latestUpdateRef.current) {
      update.vessels = [...latestUpdateRef.current.vessels, ...update.vessels]
      update.geojson = buildGeoJSON(update.vessels)
    }
    
    pendingUpdateRef.current = update
    latestUpdateRef.current = update

    if (flushTimeoutRef.current !== null) {
      return
    }

    const elapsed = Date.now() - lastFlushRef.current
    if (elapsed >= UPDATE_INTERVAL_MS) {
      flushPendingUpdate()
      return
    }

    flushTimeoutRef.current = window.setTimeout(() => {
      flushTimeoutRef.current = null
      flushPendingUpdate()
    }, UPDATE_INTERVAL_MS - elapsed)
  })

  const handleIncomingPayload = useEffectEvent((payload: VesselSocketPayload) => {
    const vessels = processFleet(normalisePayload(payload), payload.timestamp)
    scheduleFlush({
      vessels,
      timestamp: payload.timestamp,
      geojson: buildGeoJSON(vessels),
    })
  })

  const startSimulation = useEffectEvent(() => {
    if (!isDemoTenant) {
      const store = useVesselStore.getState()
      store.setWsStatus("degraded")
      store.setDataStale(true)
      feedLossControllerRef.current.onConnectionLost()
      return
    }

    stopSimulation()
    void import("@/demo/load-simulation-engine").then(async ({ loadSimulationEngine }) => {
      const SimulationEngine = await loadSimulationEngine()
      const simulation = new SimulationEngine((vessels: Vessel[]) => {
        handleIncomingPayload(buildSimulationPayload(vessels))
      }, 600)

      simulation.start()
      simulationRef.current = simulation

      const store = useVesselStore.getState()
      store.setWsStatus("connected")
      store.setDataStale(false)
      feedLossControllerRef.current.onConnected()
    })
  })

  const connect = useEffectEvent(() => {
    if (!WS_URL || WS_URL === "ws://localhost:8000/ws/vessels") {
      startSimulation()
      return
    }

    stopSimulation()
    clearReconnectTimer()

    const store = useVesselStore.getState()
    store.setWsStatus("connecting")
    feedLossControllerRef.current.onConnectionLost()

    const socket = new WebSocket(WS_URL)
    socketRef.current = socket

    let startHandled = false
    const coldStartTimeoutId = window.setTimeout(() => {
      if (socketRef.current?.readyState !== WebSocket.OPEN) {
        console.warn("WS connect timeout, falling back to simulation")
        startHandled = true
        socket.close()
        socketRef.current = null
        startSimulation()
      }
    }, 2500)

    socket.onopen = () => {
      if (startHandled) return
      clearTimeout(coldStartTimeoutId)
      Sentry.addBreadcrumb({ category: "websocket", level: "info", message: "Vessel websocket connected" })
      reconnectDelayRef.current = INITIAL_RECONNECT_DELAY_MS
      const currentStore = useVesselStore.getState()
      currentStore.setWsStatus("connected")
      currentStore.setDataStale(false)
      feedLossControllerRef.current.onConnected()
    }

    socket.onmessage = (event) => {
      try {
        handleIncomingPayload(JSON.parse(event.data) as VesselSocketPayload)
      } catch {
        const currentStore = useVesselStore.getState()
        currentStore.setWsStatus("error")
      }
    }

    socket.onerror = () => {
      const currentStore = useVesselStore.getState()
      currentStore.setWsStatus("error")
      currentStore.setDataStale(true)
      feedLossControllerRef.current.onConnectionLost()
    }

    socket.onclose = () => {
      Sentry.addBreadcrumb({ category: "websocket", level: "warning", message: "Vessel websocket disconnected" })
      socketRef.current = null

      if (manualCloseRef.current) {
        return
      }

      const currentStore = useVesselStore.getState()
      currentStore.setWsStatus("reconnecting")
      currentStore.setDataStale(true)
      feedLossControllerRef.current.onConnectionLost()

      const delay = reconnectDelayRef.current
      reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 2, MAX_RECONNECT_DELAY_MS)
      reconnectTimeoutRef.current = window.setTimeout(() => {
        reconnectTimeoutRef.current = null
        connect()
      }, delay)
    }
  })

  useEffect(() => {
    if (!enabled) {
      return
    }

    manualCloseRef.current = false
    connect()

    return () => {
      manualCloseRef.current = true

      if (flushTimeoutRef.current !== null) {
        window.clearTimeout(flushTimeoutRef.current)
        flushTimeoutRef.current = null
      }

      clearReconnectTimer()
      socketRef.current?.close()
      socketRef.current = null
      stopSimulation()
      feedLossControllerRef.current.dispose()
    }
  }, [clearReconnectTimer, connect, enabled, stopSimulation])

  useEffect(() => {
    if (!map || !latestUpdateRef.current) {
      return
    }

    setGeoJSONSourceData(map, MAP_SOURCE_IDS.vessels, latestUpdateRef.current.geojson)
    setGeoJSONSourceData(map, MAP_SOURCE_IDS.vesselClusters, latestUpdateRef.current.geojson)
    setClusterMode(map, clusterModeRef.current)
  }, [map])

  useEffect(() => {
    if (isOperationalTenant && !WS_URL) {
      const store = useVesselStore.getState()
      store.setWsStatus("degraded")
      store.setDataStale(true)
      feedLossControllerRef.current.onConnectionLost()
    }
  }, [])
}
