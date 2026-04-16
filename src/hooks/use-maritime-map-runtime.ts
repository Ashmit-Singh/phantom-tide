import type { Point } from "geojson"
import { useEffect, useRef, useState, type RefObject } from "react"
import type { GeoJSONSource, MapMouseEvent, MapboxGeoJSONFeature, Popup } from "mapbox-gl"
import mapboxgl from "mapbox-gl"
import type { MapRef } from "react-map-gl/mapbox"
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from "@/components/map/map-config"
import { registerVesselIconFactory } from "@/components/map/vessel-icons"
import { syncMapVisibility, ensureMaritimeLayerStack, setClusterMode, setGeoJSONSourceData, syncSelectedRoute, syncSelectedVesselOverlay } from "@/lib/map-runtime"
import { buildGeoJSON } from "@/lib/map-geojson"
import { timeAgo } from "@/lib/utils"
import { useVesselRouteQuery } from "@/hooks/use-vessel-route-query"
import { useMapStore } from "@/stores/map-store"
import { selectVessel, useVesselStore } from "@/stores/vessel-store"

function featureLayerId(feature: MapboxGeoJSONFeature) {
  return feature.layer?.id || ""
}

function buildPopupMarkup(feature: mapboxgl.MapboxGeoJSONFeature) {
  const properties = feature.properties as Record<string, string | number | undefined>
  const name = String(properties.name || "Unknown vessel")
  const mmsi = String(properties.mmsi || "Unknown")
  const speed = Number(properties.speed || 0)
  const heading = Number(properties.heading || 0)
  const lastSeen = Number(properties.last_seen || Date.now())

  return `
    <div class="sentinel-vessel-popup__body">
      <div class="sentinel-vessel-popup__title">${name}</div>
      <div class="sentinel-vessel-popup__meta">
        <div>MMSI ${mmsi}</div>
        <div>SPD ${speed.toFixed(1)} kts</div>
        <div>HDG ${heading.toFixed(0)}°</div>
        <div>Last seen ${timeAgo(lastSeen)}</div>
      </div>
    </div>
  `
}

/** Owns the imperative Mapbox runtime: sources, layers, hover/click behavior, overlays, and animations. */
export function useMaritimeMapRuntime(mapRef: RefObject<MapRef | null>) {
  const activeLayers = useMapStore((state) => state.activeLayers)
  const clearSelection = useMapStore((state) => state.clearSelection)
  const monitoredZone = useMapStore((state) => state.monitoredZone)
  const selectVesselMmsi = useMapStore((state) => state.selectVessel)
  const selectedVesselMmsi = useMapStore((state) => state.selectedVesselMmsi)
  const showRouteTrail = useMapStore((state) => state.showRouteTrail)
  const vessels = useVesselStore((state) => Array.from(state.vessels.values()))
  const vesselCount = useVesselStore((state) => state.vessels.size)
  const selectedVessel = useVesselStore(selectVessel(selectedVesselMmsi || ""))
  const { data: routeWaypoints = [] } = useVesselRouteQuery(selectedVesselMmsi, showRouteTrail && !!selectedVesselMmsi)
  const popupRef = useRef<Popup | null>(null)
  const fittedZoneRef = useRef<string | null>(null)
  const pulseAnimationFrameRef = useRef<number | null>(null)
  const routeAnimationFrameRef = useRef<number | null>(null)
  const [heatmapPaused, setHeatmapPaused] = useState(
    typeof document !== "undefined" ? document.hidden : false,
  )

  const map = mapRef.current?.getMap() ?? null

  useEffect(() => {
    if (!map) {
      return
    }

    popupRef.current = new mapboxgl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 16,
      className: "sentinel-vessel-popup",
    })

    const unregisterIcons = registerVesselIconFactory(map)
    const syncStyle = () => ensureMaritimeLayerStack(map)

    syncStyle()
    map.on("styledata", syncStyle)

    return () => {
      unregisterIcons()
      popupRef.current?.remove()
      popupRef.current = null
      map.off("styledata", syncStyle)
    }
  }, [map])

  useEffect(() => {
    const handleVisibilityChange = () => setHeatmapPaused(document.hidden)
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  useEffect(() => {
    if (!map) {
      return
    }

    const geojson = buildGeoJSON(vessels)
    setGeoJSONSourceData(map, MAP_SOURCE_IDS.vessels, geojson)
    setGeoJSONSourceData(map, MAP_SOURCE_IDS.vesselClusters, geojson)
  }, [map, vessels])

  useEffect(() => {
    if (!map) {
      return
    }

    setClusterMode(map, vesselCount > 300)
    syncMapVisibility(map, activeLayers, {
      clusterEnabled: vesselCount > 300,
      heatmapPaused,
      hasSelectedVessel: !!selectedVessel,
      hasDarkSelectedVessel: selectedVessel?.aisStatus === "dark",
      showRouteTrail,
    })
  }, [activeLayers, heatmapPaused, map, selectedVessel, showRouteTrail, vesselCount])

  useEffect(() => {
    if (!map) {
      return
    }

    const syncOverlay = () => syncSelectedVesselOverlay(map, selectedVessel || null)
    syncOverlay()
    map.on("move", syncOverlay)
    map.on("zoom", syncOverlay)

    return () => {
      map.off("move", syncOverlay)
      map.off("zoom", syncOverlay)
    }
  }, [map, selectedVessel])

  useEffect(() => {
    if (!map) {
      return
    }

    syncSelectedRoute(map, showRouteTrail ? routeWaypoints : [])
  }, [map, routeWaypoints, showRouteTrail])

  useEffect(() => {
    if (!map || !selectedVessel) {
      return
    }

    map.flyTo({
      center: selectedVessel.position,
      zoom: Math.max(map.getZoom(), 7),
      duration: 1200,
    })
  }, [map, selectedVessel?.mmsi])

  useEffect(() => {
    if (!map || fittedZoneRef.current === monitoredZone.id) {
      return
    }

    map.fitBounds(monitoredZone.bounds, {
      padding: {
        top: 64,
        right: 420,
        bottom: 40,
        left: 340,
      },
      duration: 1200,
    })

    fittedZoneRef.current = monitoredZone.id
  }, [map, monitoredZone])

  useEffect(() => {
    if (!map) {
      return
    }

    const handleMouseMove = (event: MapMouseEvent) => {
      const features = map.queryRenderedFeatures(event.point, {
        layers: [
          MAP_LAYER_IDS.clusterCircles,
          MAP_LAYER_IDS.clusterCount,
          MAP_LAYER_IDS.vesselIcons,
          MAP_LAYER_IDS.vesselCircles,
        ],
      })

      const vesselFeature = features.find(
        (feature) =>
          featureLayerId(feature) === MAP_LAYER_IDS.vesselIcons ||
          featureLayerId(feature) === MAP_LAYER_IDS.vesselCircles,
      )

      const clusterFeature = features.find(
        (feature) =>
          featureLayerId(feature) === MAP_LAYER_IDS.clusterCircles ||
          featureLayerId(feature) === MAP_LAYER_IDS.clusterCount,
      )

      map.getCanvas().style.cursor = vesselFeature || clusterFeature ? "pointer" : ""

      if (!vesselFeature) {
        popupRef.current?.remove()
        return
      }

      const pointFeature = vesselFeature.geometry as Point
      popupRef.current
        ?.setLngLat(pointFeature.coordinates as [number, number])
        .setHTML(buildPopupMarkup(vesselFeature))
        .addTo(map)
    }

    const handleClick = (event: MapMouseEvent) => {
      const features = map.queryRenderedFeatures(event.point, {
        layers: [
          MAP_LAYER_IDS.clusterCircles,
          MAP_LAYER_IDS.clusterCount,
          MAP_LAYER_IDS.vesselIcons,
          MAP_LAYER_IDS.vesselCircles,
        ],
      })
      const clusterFeature = features.find(
        (feature) =>
          featureLayerId(feature) === MAP_LAYER_IDS.clusterCircles ||
          featureLayerId(feature) === MAP_LAYER_IDS.clusterCount,
      )

      if (clusterFeature) {
        const clusterId = Number((clusterFeature.properties as Record<string, unknown>).cluster_id)
        const source = map.getSource(MAP_SOURCE_IDS.vesselClusters) as GeoJSONSource | undefined
        source?.getClusterExpansionZoom(clusterId, (_error, zoom) => {
          const geometry = clusterFeature.geometry as Point
          map.flyTo({
            center: geometry.coordinates as [number, number],
            zoom: zoom ?? Math.max(map.getZoom() + 1, 7),
            duration: 800,
          })
        })
        return
      }

      const vesselFeature = features.find(
        (feature) =>
          featureLayerId(feature) === MAP_LAYER_IDS.vesselIcons ||
          featureLayerId(feature) === MAP_LAYER_IDS.vesselCircles,
      )
      if (vesselFeature) {
        const mmsi = String((vesselFeature.properties as Record<string, unknown>).mmsi || "")
        const geometry = vesselFeature.geometry as Point
        if (mmsi) {
          selectVesselMmsi(mmsi)
          map.flyTo({
            center: geometry.coordinates as [number, number],
            zoom: Math.max(map.getZoom(), 7),
            duration: 1200,
          })
        }
        return
      }

      popupRef.current?.remove()
      clearSelection()
    }

    map.on("mousemove", handleMouseMove)
    map.on("click", handleClick)

    return () => {
      map.off("mousemove", handleMouseMove)
      map.off("click", handleClick)
      map.getCanvas().style.cursor = ""
    }
  }, [clearSelection, map, selectVesselMmsi])

  useEffect(() => {
    if (!map || !selectedVessel || !map.getLayer(MAP_LAYER_IDS.selectedVesselPulse)) {
      return
    }

    let start: number | null = null
    const duration = 1500

    const animate = (timestamp: number) => {
      if (start === null) {
        start = timestamp
      }

      const progress = ((timestamp - start) % duration) / duration
      const radius = 8 + progress * 14
      const opacity = 0.78 - progress * 0.48

      if (map.getLayer(MAP_LAYER_IDS.selectedVesselPulse)) {
        map.setPaintProperty(MAP_LAYER_IDS.selectedVesselPulse, "circle-radius", radius)
        map.setPaintProperty(MAP_LAYER_IDS.selectedVesselPulse, "circle-opacity", opacity)
      }

      pulseAnimationFrameRef.current = window.requestAnimationFrame(animate)
    }

    pulseAnimationFrameRef.current = window.requestAnimationFrame(animate)

    return () => {
      if (pulseAnimationFrameRef.current !== null) {
        window.cancelAnimationFrame(pulseAnimationFrameRef.current)
        pulseAnimationFrameRef.current = null
      }
    }
  }, [map, selectedVessel?.mmsi])

  useEffect(() => {
    if (!map || !showRouteTrail || routeWaypoints.length < 2 || !map.getLayer(MAP_LAYER_IDS.routeTrail)) {
      return
    }

    let start: number | null = null
    const duration = 1200

    const animate = (timestamp: number) => {
      if (start === null) {
        start = timestamp
      }

      const progress = Math.min(1, (timestamp - start) / duration)
      const leadingDash = Math.max(0.1, progress * 10)
      const trailingGap = Math.max(0.15, 6 - progress * 5.85)

      if (map.getLayer(MAP_LAYER_IDS.routeTrail)) {
        map.setPaintProperty(MAP_LAYER_IDS.routeTrail, "line-dasharray", [
          leadingDash,
          trailingGap,
          0.1,
          trailingGap,
        ])
      }

      if (progress < 1) {
        routeAnimationFrameRef.current = window.requestAnimationFrame(animate)
        return
      }

      if (map.getLayer(MAP_LAYER_IDS.routeTrail)) {
        map.setPaintProperty(MAP_LAYER_IDS.routeTrail, "line-dasharray", [10, 0.1])
      }
    }

    routeAnimationFrameRef.current = window.requestAnimationFrame(animate)

    return () => {
      if (routeAnimationFrameRef.current !== null) {
        window.cancelAnimationFrame(routeAnimationFrameRef.current)
        routeAnimationFrameRef.current = null
      }
    }
  }, [map, routeWaypoints, showRouteTrail])
}
