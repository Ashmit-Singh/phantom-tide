export interface RiskFactors {
  ais_gap: number
  route_deviation: number
  sanctions: number
  dark_history: number
  loitering: number
  speed_anomaly: number
  zone_risk: number
}

export interface RiskScore {
  total: number
  factors: RiskFactors
  confidence: number
}

export interface DetectedAnomaly {
  type: "gap" | "jump" | "loitering" | "rendezvous"
  severity: number
  timestamp: number
}

export interface ReappearancePrediction {
  mmsi: string
  center: [number, number]
  radiusKm: number
  probableDirection: number
  updatedAt: number
}

export interface CorrelationLink {
  id: string
  aMmsi: string
  bMmsi: string
  type: "rendezvous" | "convoy" | "co-location"
  strength: number
  updatedAt: number
}

export interface RiskTimelinePoint {
  t: number
  score: number
  events: Array<"ais_loss" | "sanctions_hit" | "reappearance">
}

export interface BriefReasoningPayload {
  risk_score: RiskScore
  top_risk_factors: Array<{ name: keyof RiskFactors; value: number }>
  detected_anomalies: DetectedAnomaly[]
  predicted_behavior: {
    probable_reappearance_radius_km: number
    probable_direction: number
  } | null
}

export interface IntelBriefRequestPayload {
  mmsi: string
  vessel_snapshot: {
    mmsi: string
    name: string
    imo: string
    flag: string
    position: [number, number]
    heading: number
    speed: number
    destination: string
    lastSeen: number
    aisStatus: string
    anomalyScore: number
    threatLevel: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  }
  alert_context?: {
    id: string
    category: string
    severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
    message: string
    timestamp: number
    threatScoreAtTime: number
  } | null
  reasoning?: BriefReasoningPayload
}
