export type MapLayer = "vessels" | "heatmap" | "risk-zones"

export interface MapViewState {
  longitude: number
  latitude: number
  zoom: number
  pitch: number
  bearing: number
}

export type ZoneType = "EXCLUSION" | "WARNING" | "EEZ"

export interface MonitoredZoneConfig {
  id: string
  name: string
  bounds: [[number, number], [number, number]]
}

export interface GeoZone {
  id: string
  name: string
  type: ZoneType
  coordinates: [number, number][][] // Polygon coordinates
}
