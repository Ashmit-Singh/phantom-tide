export const MAP_CONFIG = {
  style: "mapbox://styles/mapbox/dark-v11",
  initialCenter: [0, 20] as [number, number],
  initialZoom: 2.5,
  minZoom: 1.5,
  maxZoom: 16,
  projection: "mercator" as const,
  antialias: true,
  attributionControl: false,
}

export const MAP_SOURCE_IDS = {
  vessels: "vessels",
  vesselClusters: "vessel-clusters",
  riskZones: "risk-zones",
  selectedVessel: "selected-vessel",
  selectedRoute: "selected-route",
} as const

export const MAP_LAYER_IDS = {
  riskZoneFill: "risk-zone-fill",
  aisHeatmap: "ais-heatmap",
  clusterCircles: "vessel-clusters-circle",
  clusterCount: "vessel-clusters-count",
  vesselCircles: "vessel-circles",
  vesselIcons: "vessel-icons",
  vesselLabels: "vessel-labels",
  routeTrail: "selected-route-trail",
  reappearanceRadius: "reappearance-radius",
  selectedVesselPulse: "selected-vessel-pulse",
} as const
