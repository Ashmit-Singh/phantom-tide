import { useCallback, useEffect, useRef } from "react"
import { toast } from "sonner"
import { useMapStore } from "@/stores/map-store"
import { useReplayStore } from "@/stores/replay-store"
import { useVesselStore } from "@/stores/vessel-store"
import type { IncidentEvent, PlaybackSpeed, ReplayFrame } from "@/types/replay"

const THROTTLE_MS = 1000 / 30
const REPLAY_MINUTES_PER_SECOND = 8

export function useReplayEngine() {
  const isPlaying = useReplayStore((state) => state.isPlaying)
  const incident = useReplayStore((state) => state.incident)
  const speed = useReplayStore((state) => state.speed)
  const autoPace = useReplayStore((state) => state.autoPace)
  const currentT = useReplayStore((state) => state.currentT)
  const firedEventIndices = useReplayStore((state) => state.firedEventIndices)

  const setCurrentT = useReplayStore((state) => state.setCurrentT)
  const setCurrentFrame = useReplayStore((state) => state.setCurrentFrame)
  const setEffectiveSpeed = useReplayStore((state) => state.setEffectiveSpeed)
  const setPlaying = useReplayStore((state) => state.setPlaying)
  const setSelectedAlertId = useReplayStore((state) => state.setSelectedAlertId)
  const markEventFired = useReplayStore((state) => state.markEventFired)

  const setVessels = useVesselStore((state) => state.setVessels)
  const selectVessel = useMapStore((state) => state.selectVessel)

  const rafRef = useRef<number>(0)
  const lastRealTimeRef = useRef<number>(0)
  const lastThrottleRef = useRef<number>(0)
  const isPlayingRef = useRef(isPlaying)
  const speedRef = useRef(speed)
  const currentTRef = useRef(currentT)
  const autoPaceRef = useRef(autoPace)

  useEffect(() => {
    isPlayingRef.current = isPlaying
  }, [isPlaying])

  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  useEffect(() => {
    currentTRef.current = currentT
  }, [currentT])

  useEffect(() => {
    autoPaceRef.current = autoPace
  }, [autoPace])

  const computeAdaptiveSpeed = useCallback(
    (t: number): PlaybackSpeed => {
      if (!incident || !autoPaceRef.current) {
        return speedRef.current
      }

      const events = incident.metadata.events
      const baseSpeed = speedRef.current
      const nextEvent = events.find((event) => event.t > t)
      const timeToNextEvent = nextEvent ? nextEvent.t - t : Number.POSITIVE_INFINITY

      if (timeToNextEvent <= 5) {
        return 1
      }

      if (timeToNextEvent > 30) {
        return Math.max(baseSpeed, 4) as PlaybackSpeed
      }

      return baseSpeed
    },
    [incident],
  )

  const fireEvent = useCallback(
    (event: IncidentEvent) => {
      if (event.mmsi) {
        selectVessel(event.mmsi)
      }

      if (event.alert_id) {
        setSelectedAlertId(event.alert_id)
      }

      if (event.type === "analyst_note" || event.type === "nominal") {
        toast.message(event.label, { duration: 2500 })
        return
      }

      if (event.type === "ais_gap") {
        toast.warning(event.label, { duration: 3500 })
        return
      }

      if (event.type === "ship_to_ship") {
        toast.error(event.label, { duration: 4500 })
        return
      }

      toast.info(event.label, { duration: 3000 })
    },
    [selectVessel, setSelectedAlertId],
  )

  const applyFrame = useCallback(
    (frame: ReplayFrame | null) => {
      if (!frame) {
        setVessels([], Date.now())
        setCurrentFrame(null)
        return
      }

      setCurrentFrame(frame)

      const now = performance.now()
      if (now - lastThrottleRef.current < THROTTLE_MS) {
        return
      }
      lastThrottleRef.current = now

      const mapped = frame.vessels.map((vessel) => ({
        mmsi: String(vessel.mmsi),
        name: vessel.name || `Vessel ${vessel.mmsi}`,
        imo: vessel.imo || "",
        callSign: vessel.callSign || vessel.call_sign || "",
        vesselType: (vessel.vesselType || vessel.vessel_type || "other") as
          | "cargo"
          | "tanker"
          | "passenger"
          | "fishing"
          | "military"
          | "naval"
          | "other",
        flag: vessel.flag || "UN",
        position: [
          vessel.longitude ?? vessel.lng ?? vessel.position?.[0] ?? 0,
          vessel.latitude ?? vessel.lat ?? vessel.position?.[1] ?? 0,
        ] as [number, number],
        course: vessel.course ?? vessel.cog ?? 0,
        heading: vessel.heading ?? 0,
        speed: vessel.speed ?? vessel.sog ?? 0,
        destination: vessel.destination || "",
        eta: vessel.eta || "",
        lastSeen: vessel.last_seen ?? vessel.lastSeen ?? Date.parse(frame.timestamp),
        aisStatus: vessel.aisStatus || (vessel.source_state === "unavailable" ? "unknown" : "active"),
        anomalyScore: vessel.anomalyScore ?? vessel.anomaly_score ?? 0,
        threatLevel: getThreatLevel(vessel.threatScore ?? vessel.threat_score ?? 0),
        threatScore: vessel.threatScore ?? vessel.threat_score ?? 0,
        history: [] as [number, number][],
        darkEvents: [],
      }))

      setVessels(mapped, Date.parse(frame.timestamp))
    },
    [setCurrentFrame, setVessels],
  )

  useEffect(() => {
    if (!isPlaying || !incident) {
      lastRealTimeRef.current = 0
      return
    }

    const duration = incident.metadata.duration_minutes

    const tick = (timestamp: number) => {
      if (!isPlayingRef.current) {
        return
      }

      if (lastRealTimeRef.current === 0) {
        lastRealTimeRef.current = timestamp
      }

      const dtReal = (timestamp - lastRealTimeRef.current) / 1000
      lastRealTimeRef.current = timestamp

      const effectiveSpeed = computeAdaptiveSpeed(currentTRef.current)
      setEffectiveSpeed(effectiveSpeed)

      const dtMinutes = dtReal * effectiveSpeed * REPLAY_MINUTES_PER_SECOND
      const newT = Math.min(currentTRef.current + dtMinutes, duration)
      const frame = findFrame(incident.frames, newT)

      currentTRef.current = newT
      setCurrentT(newT)
      applyFrame(frame)

      incident.metadata.events.forEach((event, index) => {
        if (event.t <= newT && !firedEventIndices.has(index)) {
          markEventFired(index)
          fireEvent(event)
        }
      })

      if (newT >= duration) {
        setPlaying(false)
        return
      }

      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
      }
    }
  }, [
    applyFrame,
    computeAdaptiveSpeed,
    firedEventIndices,
    fireEvent,
    incident,
    isPlaying,
    markEventFired,
    setCurrentT,
    setEffectiveSpeed,
    setPlaying,
  ])

  useEffect(() => {
    if (!incident) {
      return
    }

    const frame = findFrame(incident.frames, currentT)
    applyFrame(frame)
  }, [applyFrame, currentT, incident])

  return null
}

function findFrame(frames: ReplayFrame[], t: number): ReplayFrame | null {
  if (frames.length === 0) {
    return null
  }

  let lo = 0
  let hi = frames.length - 1
  let result = frames[0]

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (frames[mid].t <= t) {
      result = frames[mid]
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }

  return result
}

function getThreatLevel(score: number) {
  if (score >= 80) return "CRITICAL" as const
  if (score >= 60) return "HIGH" as const
  if (score >= 40) return "MEDIUM" as const
  return "LOW" as const
}
