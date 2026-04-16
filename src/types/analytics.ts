// ─── Analytics Panel Types ─────────────────────────────────────────────────
// Data shapes for the 6 Recharts visualizations in the Analytics tab.

export type TimeRange = "1h" | "6h" | "24h" | "7d"

export interface AlertTimelinePoint {
  hour: string
  critical: number
  high: number
  medium: number
  low: number
}

export interface AnomalyBucket {
  range: string
  count: number
  fill: string
}

export interface ZoneEventEntry {
  zone: string
  events: number
  fill: string
}

export interface RiskyVesselEntry {
  name: string
  mmsi: string
  score: number
  fill: string
}

export interface EngineAgreementPoint {
  date: string
  agreement: number
}

export interface RawVsReconciledPoint {
  timestamp: string
  raw_score: number
  reconciled_score: number
}

export interface AnalyticsData {
  alertTimeline: AlertTimelinePoint[]
  anomalyDistribution: AnomalyBucket[]
  darkEventsByZone: ZoneEventEntry[]
  topRiskyVessels: RiskyVesselEntry[]
  engineAgreementRate: EngineAgreementPoint[]
  reconciledVsRaw: RawVsReconciledPoint[]
}
