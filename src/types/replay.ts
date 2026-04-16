import type { Alert } from "./alerts"
import type { VesselPosition } from "./vessel"

export type ReplaySourceState = "validated" | "degraded" | "unavailable"

export type IncidentEventType =
  | "nominal"
  | "ais_gap"
  | "sar_contact"
  | "ship_to_ship"
  | "evidence_ingested"
  | "analyst_note"

export interface IncidentEvent {
  t: number // minutes from replay start
  type: IncidentEventType
  label: string
  timestamp: string
  mmsi?: string
  alert_id?: string
}

export interface ReplayEvidenceNode {
  artifact_id: string
  type: string
  label: string
  source_state?: ReplaySourceState
  vessel_name?: string
  sensor?: string
  raw_payload_hash?: string
  raw_payload_hex?: string
  observed_at?: string
  ingested_at?: string
  details?: string
  derived_from?: string[]
  coordinates?: [number, number]
  track?: [number, number][]
}

export interface ReplayTriagePayload {
  alert_id: string
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED"
  priority: number
  deterministic_finding: {
    type: string
    rule_triggered: string
    timestamp: string
  }
  intel_brief: string
  evidence_tree: Record<string, ReplayEvidenceNode>
}

export interface ReplayAlert extends Alert {
  triage_payload: ReplayTriagePayload
}

export interface ReplayDataGap {
  id: string
  label: string
  source_state: ReplaySourceState
  vessel_mmsi?: string
  coordinates: [number, number]
}

export interface ReplayLogEntry {
  id: string
  level: "nominal" | "warning" | "critical"
  message: string
  artifact_ids?: string[]
}

export interface ReplayFrame {
  t: number // minutes from replay start
  timestamp: string
  ingested_cutoff: string
  vessels: VesselPosition[]
  active_alerts: ReplayAlert[]
  log: ReplayLogEntry[]
  data_gaps: ReplayDataGap[]
}

export interface IncidentReplay {
  metadata: {
    incident_id: string
    vessel_name: string
    mmsi: string
    title: string
    description: string
    timezone: string
    start_time: string
    end_time: string
    duration_minutes: number
    events: IncidentEvent[]
    replay_query: string
  }
  frames: ReplayFrame[]
}

export type AnnotationType = "observation" | "hypothesis" | "question"

export interface ReplayAnnotation {
  id: string
  t: number // minutes from replay start
  text: string
  type: AnnotationType
  createdAt: number
}

export type PlaybackSpeed = 0.5 | 1 | 2 | 4 | 8
