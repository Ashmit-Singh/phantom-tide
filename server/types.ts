export type TenantMode = "operational" | "demo" | "training" | "test"

export type Role =
  | "service_account"
  | "analyst"
  | "watch_commander"
  | "interdiction_officer"
  | "admin"
  | "auditor"

export type AuditEventType =
  | "INGEST_ACCEPTED"
  | "INGEST_REJECTED"
  | "BRIEF_VIEWED"
  | "BOARDING_PACKAGE_CREATED"
  | "FEEDBACK_RECORDED"
  | "REPLAY_OPENED"
  | "LLM_FAILURE"
  | "CITATION_VERIFICATION_FAILED"

export type ConfidenceLabel = "LOW" | "MEDIUM" | "HIGH"

export type NarrativeSummary = Readonly<{
  summary_text: string
  generated_at: string
  model_id: string
  artifact_ids_cited: readonly string[]
  confidence_label: ConfidenceLabel
}>

export interface AuthClaims {
  sub: string
  tenant_id: string
  role: Role
  exp: number
  iat?: number
  iss?: string
  aud?: string
  [key: string]: unknown
}

export interface RouteContext {
  traceId: string
  tenantId: string | null
  actorId: string | null
  role: Role | null
}

export interface TenantRow {
  id: string
  name: string
  mode: TenantMode
}

export interface ArtifactRow {
  id: string
  tenant_id: string
  ingest_ts: string
  event_time: string
  ingest_time: string
  sha256_hex: string
  raw_blob_path: string
  source_feed: string
  parsed_fields: Record<string, unknown>
}

export interface VesselStateRow {
  id: string
  tenant_id: string
  artifact_id: string
  vessel_mmsi: string
  vessel_name: string
  imo: string
  lat: number
  lon: number
  heading: number
  speed: number
  destination: string
  ais_status: string
  source_feed: string
  cluster_id: string
  event_time: string
  ingest_time: string
  status_flags: string[]
}

export interface FindingRow {
  id: string
  tenant_id: string
  artifact_id: string
  vessel_mmsi: string
  finding_type: string
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  started_at: string
  details: Record<string, unknown>
}

export interface AlertRow {
  id: string
  tenant_id: string
  finding_id: string
  artifact_ids: string[]
  vessel_mmsi: string
  category: string
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED"
  opened_at: string
  data_freshness_ms: number
  source_state: "validated" | "degraded" | "unavailable"
  message: string
}

export interface AuditLogRow {
  id: string
  tenant_id: string
  actor_id: string | null
  event_type: AuditEventType
  entity_type: string
  entity_id: string
  before_hash: string | null
  after_hash: string
  created_at: string
  context: Record<string, unknown>
}

export interface OperatorFeedbackRow {
  id: string
  analyst_id: string
  tenant_id: string
  artifact_id: string
  alert_id: string
  outcome_label: "TRUE_POSITIVE" | "FALSE_POSITIVE" | "ESCALATED" | "DISMISSED"
  notes: string
  created_at: string
}

export interface ReplayAnnotationRow {
  id: string
  incident_id: string
  analyst_id: string
  artifact_id: string
  note: string
  created_at: string
}

export interface DatabaseState {
  tenants: TenantRow[]
  artifacts: ArtifactRow[]
  vessel_state: VesselStateRow[]
  findings: FindingRow[]
  alerts: AlertRow[]
  audit_log: AuditLogRow[]
  operator_feedback: OperatorFeedbackRow[]
  replay_annotations: ReplayAnnotationRow[]
}

export interface IngestVesselPayload {
  mmsi: string
  name: string
  imo?: string
  lat: number
  lon: number
  heading: number
  speed: number
  destination?: string
  ais_status: "active" | "dark" | "spoofed" | "unknown"
  event_time: string
}

export interface IngestPayload {
  tenant_id: string
  source_feed: string
  vessels: IngestVesselPayload[]
}

export interface SignedEnvelope<TPayload> {
  token: string
  payload: TPayload
}
