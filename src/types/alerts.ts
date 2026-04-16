import { ThreatLevel } from "./vessel"

export type AlertSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
export type AlertCategory = "DARK_VESSEL" | "SPOOFING" | "ZONE_VIOLATION" | "HIGH_SPEED" | "ANOMALY" | "INTELLIGENCE" | "FEED_LOSS"

export interface Alert {
  id: string
  vesselMmsi: string
  vesselName: string
  category: AlertCategory
  severity: AlertSeverity
  message: string
  timestamp: number
  read: boolean
  threatScoreAtTime: number
  location: [number, number]
}

export type AlertSortMode = "score" | "time" | "zone"
