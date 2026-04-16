export type ThreatLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
export type AISStatus = "active" | "dark" | "spoofed" | "unknown"
export type VesselType = "cargo" | "tanker" | "passenger" | "fishing" | "military" | "naval" | "other"
export type VesselMapStatus = "normal" | "dark" | "degraded"

export type GeoPosition = [number, number] // [longitude, latitude]

export interface VesselPosition {
  mmsi: string | number
  name?: string
  imo?: string
  call_sign?: string
  callSign?: string
  vessel_type?: VesselType | string
  vesselType?: VesselType | string
  flag?: string
  longitude?: number
  latitude?: number
  lng?: number
  lat?: number
  position?: GeoPosition
  course?: number
  cog?: number
  heading?: number
  speed?: number
  sog?: number
  destination?: string
  eta?: string
  last_seen?: number
  lastSeen?: number
  timestamp?: number
  status?: string
  aisStatus?: AISStatus
  source_state?: "validated" | "degraded" | "unavailable"
  anomaly_score?: number
  anomalyScore?: number
  threat_score?: number
  threatScore?: number
}

export interface VesselRouteWaypoint {
  coordinates: GeoPosition
  timestamp: number
}

export interface RiskFactor {
  id: string
  description: string
  scoreImpact: number
}

export interface DarkEvent {
  id: string
  mmsi: string
  startTime: number
  endTime: number | null
  lastKnownPosition: GeoPosition
  estimatedPosition: GeoPosition | null
  durationMinutes: number
  riskFactors: RiskFactor[]
}

export interface Vessel {
  mmsi: string
  name: string
  imo: string
  callSign: string
  vesselType: VesselType
  flag: string
  position: GeoPosition
  course: number // COG in degrees
  heading: number // True heading
  speed: number // SOG in knots
  destination: string
  eta: string
  lastSeen: number // Unix timestamp
  aisStatus: AISStatus
  anomalyScore: number // 0-100
  threatLevel: ThreatLevel
  threatScore: number // 0-100
  history: GeoPosition[]
  darkEvents: DarkEvent[]
}

export interface OwnershipNode {
  id: string
  label: string
  entity: string
  jurisdiction?: string
  suspicious?: boolean
  note?: string
}

export interface IntelBriefArtifact {
  artifact_id: string
  type: string
  sha256_hex?: string
  ingest_ts?: string
  source_feed?: string
  tenant_id?: string
  vessel_name?: string
  mmsi?: string | null
  behavior?: string
  rule_name?: string
  details?: string
  observed_at?: string
  source_state?: string
  degraded?: boolean
  parsed_fields?: Record<string, unknown>
}

export interface IntelBriefLine {
  text: string
  artifact_ids: string[]
}

export interface IntelEvidencePackage {
  case_context: {
    alert_id: string
    finding_type: string
    severity: ThreatLevel
  }
  evidence: IntelBriefArtifact[]
}

export interface IntelBriefCitation {
  artifact_id: string
  span_start: number
  span_end: number
}

export interface IntelBrief {
  id: string
  alert_id: string
  vessel_name: string
  mmsi: string
  finding_type: string
  severity: ThreatLevel
  status: "VERIFIED" | "INSUFFICIENT_EVIDENCE"
  grounded: boolean
  summary_text: string
  bluf: IntelBriefLine | null
  key_evidence: IntelBriefLine[]
  missing_data_warnings: IntelBriefLine[]
  evidence_package: IntelEvidencePackage
  citations: IntelBriefCitation[]
  generated_at: string
  verifier_notes: string[]
  authoritativeEnvelopeVerified?: boolean
  citation_warnings?: string[]
}
