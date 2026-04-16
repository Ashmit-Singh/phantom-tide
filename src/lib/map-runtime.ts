import type { FeatureCollection, LineString, Point } from "geojson"
import type { AnyLayer, ExpressionSpecification, GeoJSONSource, GeoJSONSourceSpecification, Map as MapboxMap, MapLayerMouseEvent, MapboxGeoJSONFeature } from "mapbox-gl"
import { MAP_LAYER_IDS, MAP_SOURCE_IDS } from "@/components/map/map-config"
import { buildRouteGeoJSON, estimateDarkRadiusKm } from "@/lib/map-geojson"
import type { MapLayer } from "@/types/map"
import type { Vessel, VesselRouteWaypoint } from "@/types/vessel"

interface SelectedVesselFeatureProperties {
  mmsi: string
  radius_px: number
}

const EMPTY_POINT_COLLECTION: FeatureCollection<Point> = {
  type: "FeatureCollection",
  features: [],
}

const EMPTY_LINE_COLLECTION: FeatureCollection<LineString, { waypointCount: number }> = {
  type: "FeatureCollection",
  features: [],
}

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

function ensureGeoJSONSource(map: MapboxMap, sourceId: string, specification: GeoJSONSourceSpecification) {
  if (!map.getSource(sourceId)) {
    map.addSource(sourceId, specification)
  }
}

function ensureLayer(map: MapboxMap, layer: AnyLayer) {
  if (!map.getLayer(layer.id)) {
    map.addLayer(layer)
  }
}

function setLayerVisibility(map: MapboxMap, layerId: string, visible: boolean) {
  if (map.getLayer(layerId)) {
    map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none")
  }
}

function featureLayerId(feature: MapboxGeoJSONFeature) {
  return feature.layer?.id || ""
}

function kilometersToPixels(map: MapboxMap, [longitude, latitude]: [number, number], radiusKm: number) {
  if (radiusKm <= 0) {
    return 0
  }

  const latitudeRadians = (latitude * Math.PI) / 180
  const longitudeDelta = radiusKm / (111.32 * Math.max(Math.cos(latitudeRadians), 0.01))
  const center = map.project([longitude, latitude])
  const edge = map.project([longitude + longitudeDelta, latitude])
  return Math.max(0, Math.abs(edge.x - center.x))
}

function buildSelectedVesselSource(
  map: MapboxMap,
  vessel: Vessel | null,
): FeatureCollection<Point, SelectedVesselFeatureProperties> {
  if (!vessel) {
    return EMPTY_POINT_COLLECTION as FeatureCollection<Point, SelectedVesselFeatureProperties>
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: vessel.position,
        },
        properties: {
          mmsi: vessel.mmsi,
          radius_px: kilometersToPixels(map, vessel.position, estimateDarkRadiusKm(vessel)),
        },
      },
    ],
  }
}

function buildVesselColorExpression() {
  return [
    "case",
    ["==", ["get", "status"], "dark"],
    "#E24B4A",
    ["==", ["get", "status"], "degraded"],
    "#EF9F27",
    "#1D9E75",
  ] as ExpressionSpecification
}

function buildClusterColorExpression() {
  return [
    "interpolate",
    ["linear"],
    [
      "/",
      ["coalesce", ["get", "anomaly_sum"], 0],
      ["max", 1, ["coalesce", ["get", "point_count"], 1]],
    ],
    0,
    "#1D9E75",
    40,
    "#EF9F27",
    70,
    "#E24B4A",
  ] as ExpressionSpecification
}

/** Adds SENTINEL's ordered source and layer stack to the active map style. */
export function ensureMaritimeLayerStack(map: MapboxMap) {
  markMeasure("sentinel-map-stack", () => {
    ensureGeoJSONSource(map, MAP_SOURCE_IDS.riskZones, {
      type: "geojson",
      data: "/data/risk-zones.geojson",
    })

    ensureGeoJSONSource(map, MAP_SOURCE_IDS.vessels, {
      type: "geojson",
      data: EMPTY_POINT_COLLECTION,
      generateId: true,
    })

    ensureGeoJSONSource(map, MAP_SOURCE_IDS.vesselClusters, {
      type: "geojson",
      data: EMPTY_POINT_COLLECTION,
      generateId: true,
      cluster: true,
      clusterMaxZoom: 10,
      clusterRadius: 40,
      clusterProperties: {
        anomaly_sum: ["+", ["coalesce", ["get", "anomaly_score"], 0]],
      },
    })

    ensureGeoJSONSource(map, MAP_SOURCE_IDS.selectedVessel, {
      type: "geojson",
      data: EMPTY_POINT_COLLECTION,
    })

    ensureGeoJSONSource(map, MAP_SOURCE_IDS.selectedRoute, {
      type: "geojson",
      data: EMPTY_LINE_COLLECTION,
      lineMetrics: true,
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.riskZoneFill,
      type: "fill",
      source: MAP_SOURCE_IDS.riskZones,
      paint: {
        "fill-color": "rgba(220, 60, 30, 0.07)",
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.aisHeatmap,
      type: "heatmap",
      source: MAP_SOURCE_IDS.vessels,
      maxzoom: 6,
      paint: {
        "heatmap-weight": [
          "interpolate",
          ["linear"],
          ["get", "anomaly_score"],
          0,
          0,
          100,
          1,
        ],
        "heatmap-intensity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          0,
          0.5,
          5,
          1.15,
        ],
        "heatmap-radius": [
          "interpolate",
          ["linear"],
          ["zoom"],
          0,
          14,
          5,
          28,
        ],
        "heatmap-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          0,
          0.55,
          5.5,
          0.75,
          6,
          0,
        ],
        "heatmap-color": [
          "interpolate",
          ["linear"],
          ["heatmap-density"],
          0,
          "rgba(29,158,117,0)",
          0.2,
          "rgba(29,158,117,0.25)",
          0.45,
          "rgba(55,138,221,0.35)",
          0.7,
          "rgba(239,159,39,0.55)",
          1,
          "rgba(226,75,74,0.75)",
        ],
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.clusterCircles,
      type: "circle",
      source: MAP_SOURCE_IDS.vesselClusters,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": buildClusterColorExpression(),
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["get", "point_count"],
          10,
          20,
          100,
          32,
          500,
          50,
        ],
        "circle-opacity": 0.82,
        "circle-stroke-color": "rgba(255,255,255,0.18)",
        "circle-stroke-width": 1.25,
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.clusterCount,
      type: "symbol",
      source: MAP_SOURCE_IDS.vesselClusters,
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-size": 12,
        "text-allow-overlap": true,
      },
      paint: {
        "text-color": "#FFFFFF",
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.vesselCircles,
      type: "circle",
      source: MAP_SOURCE_IDS.vessels,
      paint: {
        "circle-color": buildVesselColorExpression(),
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["zoom"],
          2,
          3,
          14,
          10,
        ],
        "circle-opacity": 0.32,
        "circle-stroke-color": "rgba(255,255,255,0.12)",
        "circle-stroke-width": 0.8,
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.vesselIcons,
      type: "symbol",
      source: MAP_SOURCE_IDS.vessels,
      layout: {
        "icon-image": [
          "concat",
          ["get", "icon_group"],
          "-",
          ["to-string", ["get", "heading_bucket"]],
        ],
        "icon-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          2,
          0.42,
          8,
          0.68,
          14,
          0.92,
        ],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.vesselLabels,
      type: "symbol",
      source: MAP_SOURCE_IDS.vessels,
      minzoom: 8,
      layout: {
        "text-field": ["get", "name"],
        "text-size": 11,
        "text-offset": [0, 1.35],
        "text-anchor": "top",
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": "#dbe3ef",
        "text-halo-color": "#0a0d14",
        "text-halo-width": 1,
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.routeTrail,
      type: "line",
      source: MAP_SOURCE_IDS.selectedRoute,
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
      paint: {
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          2,
          1.5,
          8,
          3,
          14,
          4.5,
        ],
        "line-opacity": 0.9,
        "line-gradient": [
          "interpolate",
          ["linear"],
          ["line-progress"],
          0,
          "rgba(255,255,255,0.05)",
          0.45,
          "rgba(255,255,255,0.16)",
          0.8,
          "rgba(255,255,255,0.36)",
          1,
          "rgba(255,255,255,0.6)",
        ],
        "line-dasharray": [0.1, 6, 0.1, 6],
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.reappearanceRadius,
      type: "circle",
      source: MAP_SOURCE_IDS.selectedVessel,
      paint: {
        "circle-radius": ["coalesce", ["get", "radius_px"], 0],
        "circle-color": "rgba(226,75,74,0.12)",
        "circle-stroke-color": "#E24B4A",
        "circle-stroke-width": 1.5,
      },
    })

    ensureLayer(map, {
      id: MAP_LAYER_IDS.selectedVesselPulse,
      type: "circle",
      source: MAP_SOURCE_IDS.selectedVessel,
      paint: {
        "circle-radius": 8,
        "circle-color": "rgba(226,75,74,0.1)",
        "circle-stroke-color": "#E24B4A",
        "circle-stroke-width": 1.5,
        "circle-opacity": 0.8,
      },
    })
  })
}

/** Updates zoom ranges so clusters own low-zoom rendering and vessel icons take over once analysts zoom in. */
export function setClusterMode(map: MapboxMap | null, enabled: boolean) {
  if (!map) {
    return
  }

  if (map.getLayer(MAP_LAYER_IDS.vesselCircles)) {
    map.setLayerZoomRange(MAP_LAYER_IDS.vesselCircles, enabled ? 10 : 0, 24)
  }

  if (map.getLayer(MAP_LAYER_IDS.vesselIcons)) {
    map.setLayerZoomRange(MAP_LAYER_IDS.vesselIcons, enabled ? 10 : 0, 24)
  }

  if (map.getLayer(MAP_LAYER_IDS.vesselLabels)) {
    map.setLayerZoomRange(MAP_LAYER_IDS.vesselLabels, enabled ? 10 : 8, 24)
  }
}

/** Syncs map overlay visibility with layer toggles, cluster mode, document visibility, and route state. */
export function syncMapVisibility(
  map: MapboxMap,
  activeLayers: Set<MapLayer>,
  options: {
    clusterEnabled: boolean
    heatmapPaused: boolean
    hasSelectedVessel: boolean
    hasDarkSelectedVessel: boolean
    showRouteTrail: boolean
  },
) {
  const vesselsVisible = activeLayers.has("vessels")

  setLayerVisibility(map, MAP_LAYER_IDS.riskZoneFill, activeLayers.has("risk-zones"))
  setLayerVisibility(map, MAP_LAYER_IDS.aisHeatmap, activeLayers.has("heatmap") && !options.heatmapPaused)
  setLayerVisibility(map, MAP_LAYER_IDS.clusterCircles, vesselsVisible && options.clusterEnabled)
  setLayerVisibility(map, MAP_LAYER_IDS.clusterCount, vesselsVisible && options.clusterEnabled)
  setLayerVisibility(map, MAP_LAYER_IDS.vesselCircles, vesselsVisible)
  setLayerVisibility(map, MAP_LAYER_IDS.vesselIcons, vesselsVisible)
  setLayerVisibility(map, MAP_LAYER_IDS.vesselLabels, vesselsVisible)
  setLayerVisibility(map, MAP_LAYER_IDS.reappearanceRadius, vesselsVisible && options.hasDarkSelectedVessel)
  setLayerVisibility(map, MAP_LAYER_IDS.selectedVesselPulse, vesselsVisible && options.hasSelectedVessel)
  setLayerVisibility(map, MAP_LAYER_IDS.routeTrail, vesselsVisible && options.hasSelectedVessel && options.showRouteTrail)
}

/** Writes the selected vessel overlay source, including the projected dark-radius ring in pixels. */
export function syncSelectedVesselOverlay(map: MapboxMap, vessel: Vessel | null) {
  const source = map.getSource(MAP_SOURCE_IDS.selectedVessel) as GeoJSONSource | undefined
  source?.setData(buildSelectedVesselSource(map, vessel))
}

/** Writes the selected route source so the trail layer can animate without rebuilding the style stack. */
export function syncSelectedRoute(map: MapboxMap, routeWaypoints: VesselRouteWaypoint[]) {
  const source = map.getSource(MAP_SOURCE_IDS.selectedRoute) as GeoJSONSource | undefined
  source?.setData(routeWaypoints.length >= 2 ? buildRouteGeoJSON(routeWaypoints) : EMPTY_LINE_COLLECTION)
}

/** Updates a GeoJSON source with the latest data payload. */
export function setGeoJSONSourceData(
  map: MapboxMap | null,
  sourceId: string,
  data: FeatureCollection<Point>,
) {
  const source = map?.getSource(sourceId) as GeoJSONSource | undefined
  source?.setData(data)
}

/** Extracts the first vessel feature under the current pointer position, if present. */
export function getRenderedVesselFeature(event: MapLayerMouseEvent) {
  return event.features?.find(
    (feature) =>
      featureLayerId(feature) === MAP_LAYER_IDS.vesselIcons ||
      featureLayerId(feature) === MAP_LAYER_IDS.vesselCircles,
  )
}

/** Extracts the first cluster feature under the current pointer position, if present. */
export function getRenderedClusterFeature(event: MapLayerMouseEvent) {
  return event.features?.find(
    (feature) =>
      featureLayerId(feature) === MAP_LAYER_IDS.clusterCircles ||
      featureLayerId(feature) === MAP_LAYER_IDS.clusterCount,
  )
}
