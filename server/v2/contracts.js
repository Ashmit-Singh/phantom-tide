import { randomUUID } from "node:crypto"

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const SOURCE_STATES = ["validated", "degraded", "simulated", "unavailable"]
export const ARTIFACT_KINDS = [
  "raw_blob",
  "raw_message",
  "source_status",
  "normalized_observation",
  "identity_claim",
  "fused_track",
  "rule_execution",
  "finding",
  "alert",
  "llm_summary",
  "operator_action",
]

export const EVENT_TYPES = [
  "SourceStatusChanged",
  "NormalizedObservation",
  "IdentityClaim",
  "FusedTrackUpdate",
  "RuleExecution",
  "DeterministicFinding",
  "AlertRaised",
  "LlmSummaryRequested",
  "LlmSummaryPublished",
]

export const TOPIC_REGISTRY = [
  {
    topic: "ingest.raw-message-recorded",
    partitionKey: "tenant_id:source_instance_id",
    schemaSubject: "ingest.raw-message-recorded-value",
    description: "Immutable recording of raw source messages before normalization.",
  },
  {
    topic: "ingest.source-status-changed",
    partitionKey: "tenant_id:source_instance_id",
    schemaSubject: "ingest.source-status-changed-value",
    description: "Explicit feed health and source-state change events surfaced to operators.",
  },
  {
    topic: "truth.normalized-observation.v1",
    partitionKey: "tenant_id:vessel_id",
    schemaSubject: "truth.normalized-observation.v1-value",
    description: "Normalized sensor observations with source state, timing, and quality evidence.",
  },
  {
    topic: "truth.identity-claim.v1",
    partitionKey: "tenant_id:vessel_id",
    schemaSubject: "truth.identity-claim.v1-value",
    description: "Auditable identity resolution claims derived from validated evidence.",
  },
  {
    topic: "truth.fused-track-update.v1",
    partitionKey: "tenant_id:vessel_id",
    schemaSubject: "truth.fused-track-update.v1-value",
    description: "Deterministic fused track snapshots emitted by spatial fusion services.",
  },
  {
    topic: "detect.rule-execution.v1",
    partitionKey: "tenant_id:vessel_id",
    schemaSubject: "detect.rule-execution.v1-value",
    description: "Rule execution coverage records for matches and non-matches.",
  },
  {
    topic: "detect.finding-created.v1",
    partitionKey: "tenant_id:vessel_id",
    schemaSubject: "detect.finding-created.v1-value",
    description: "Deterministic findings produced by the rule engine.",
  },
  {
    topic: "ops.alert-raised.v1",
    partitionKey: "tenant_id:alert_id",
    schemaSubject: "ops.alert-raised.v1-value",
    description: "Operator-visible alerts built from deterministic findings.",
  },
  {
    topic: "ops.alert-status-changed.v1",
    partitionKey: "tenant_id:alert_id",
    schemaSubject: "ops.alert-status-changed.v1-value",
    description: "Acknowledgement, escalation, resolution, and suppression transitions.",
  },
  {
    topic: "ops.operator-action-recorded.v1",
    partitionKey: "tenant_id:alert_id",
    schemaSubject: "ops.operator-action-recorded.v1-value",
    description: "Immutable operator actions for casework and post-incident investigation.",
  },
  {
    topic: "ops.llm-summary-requested.v1",
    partitionKey: "tenant_id:alert_id",
    schemaSubject: "ops.llm-summary-requested.v1-value",
    description: "Grounded summary requests that define allowed and forbidden claim types.",
  },
  {
    topic: "ops.llm-summary-published.v1",
    partitionKey: "tenant_id:alert_id",
    schemaSubject: "ops.llm-summary-published.v1-value",
    description: "Citation-verified summary text that is safe for operator display.",
  },
]

function makeEnum(name, symbols, doc) {
  return { name, type: "enum", symbols, doc }
}

function nullable(type) {
  return ["null", type]
}

function uuidField(name, doc) {
  return { name, type: "string", doc }
}

function makeEnvelopeFields(artifactKind, payloadSchema) {
  return [
    uuidField("event_id", "Globally unique event identifier."),
    { name: "event_type", type: "string", doc: "Logical event type." },
    { name: "event_version", type: "int", doc: "Schema and contract version." },
    uuidField("tenant_id", "Tenant identifier."),
    uuidField("artifact_id", "Artifact identifier mapped 1:1 to prov.artifacts."),
    {
      name: "artifact_kind",
      type: makeEnum(
        "ArtifactKind",
        ARTIFACT_KINDS,
        "Artifact category referenced by the event envelope.",
      ),
      default: artifactKind,
    },
    {
      name: "parent_artifact_ids",
      type: { type: "array", items: "string" },
      doc: "Immediate parent artifacts that support provenance traversal.",
    },
    uuidField("transformation_run_id", "Transformation run that produced this event."),
    uuidField("trace_id", "Distributed trace identifier."),
    { name: "partition_key", type: "string" },
    { name: "classification", type: "string" },
    {
      name: "source_state",
      type: makeEnum(
        "SourceState",
        SOURCE_STATES,
        "Declared source state. Must never be inferred downstream.",
      ),
    },
    { name: "occurred_at", type: "string" },
    { name: "produced_at", type: "string" },
    { name: "supersedes_artifact_id", type: nullable("string"), default: null },
    { name: "payload", type: payloadSchema },
  ]
}

function observationPayloadSchema() {
  return {
    type: "record",
    name: "NormalizedObservationPayload",
    fields: [
      uuidField("observation_id", "Observation primary identifier."),
      uuidField("source_instance_id", "Source instance that emitted the raw message."),
      uuidField("source_message_id", "Raw message identifier."),
      uuidField("vessel_id", "Resolved vessel identifier."),
      { name: "observed_at", type: "string" },
      { name: "ingested_at", type: "string" },
      {
        name: "source_state",
        type: makeEnum("NormalizedObservationState", SOURCE_STATES),
      },
      { name: "sensor_modality", type: "string" },
      {
        name: "identity",
        type: {
          type: "record",
          name: "ObservationIdentity",
          fields: [
            { name: "mmsi", type: nullable("long"), default: null },
            { name: "imo", type: nullable("long"), default: null },
            { name: "callsign", type: nullable("string"), default: null },
            { name: "flag", type: nullable("string"), default: null },
          ],
        },
      },
      {
        name: "kinematics",
        type: {
          type: "record",
          name: "ObservationKinematics",
          fields: [
            { name: "lat", type: nullable("double"), default: null },
            { name: "lon", type: nullable("double"), default: null },
            { name: "sog_knots", type: nullable("double"), default: null },
            { name: "cog_deg", type: nullable("double"), default: null },
            { name: "heading_deg", type: nullable("double"), default: null },
            { name: "nav_status", type: nullable("string"), default: null },
          ],
        },
      },
      {
        name: "quality",
        type: {
          type: "record",
          name: "ObservationQuality",
          fields: [
            { name: "positional_accuracy_m", type: nullable("double"), default: null },
            { name: "freshness_ms", type: "long" },
            { name: "signature_status", type: "string" },
            { name: "schema_valid", type: "boolean" },
          ],
        },
      },
      {
        name: "provenance",
        type: {
          type: "record",
          name: "ObservationProvenance",
          fields: [
            { name: "payload_hash", type: "string" },
            uuidField("raw_blob_id", "Immutable raw object identifier."),
            uuidField("raw_message_id", "Immutable raw message identifier."),
          ],
        },
      },
    ],
  }
}

function findingPayloadSchema() {
  return {
    type: "record",
    name: "DeterministicFindingPayload",
    fields: [
      uuidField("finding_id", "Finding primary identifier."),
      uuidField("rule_execution_id", "Rule execution backing this finding."),
      uuidField("vessel_id", "Affected vessel identifier."),
      { name: "finding_type", type: "string" },
      { name: "severity", type: "string" },
      { name: "starts_at", type: "string" },
      { name: "ends_at", type: nullable("string"), default: null },
      { name: "deterministic_score", type: "double" },
      { name: "confidence", type: "double" },
      {
        name: "source_state",
        type: makeEnum("DeterministicFindingState", SOURCE_STATES),
      },
      {
        name: "geometry",
        type: {
          type: "record",
          name: "FindingGeometry",
          fields: [
            { name: "type", type: "string" },
            { name: "lat", type: nullable("double"), default: null },
            { name: "lon", type: nullable("double"), default: null },
          ],
        },
      },
      {
        name: "evidence_parameters",
        type: {
          type: "map",
          values: ["null", "string", "double", "long", "boolean"],
        },
        default: {},
      },
      {
        name: "evidence_artifact_ids",
        type: { type: "array", items: "string" },
      },
    ],
  }
}

export const EVENT_SCHEMAS = {
  SourceStatusChanged: {
    type: "record",
    name: "SourceStatusChangedEvent",
    namespace: "sentinel.v2.ingest",
    doc: "Feed health and source-state changes emitted by the health monitor.",
    fields: makeEnvelopeFields("source_status", {
      type: "record",
      name: "SourceStatusChangedPayload",
      fields: [
        uuidField("source_instance_id", "Source instance identifier."),
        uuidField("ingestion_run_id", "Ingestion run identifier."),
        { name: "previous_state", type: makeEnum("PreviousSourceState", SOURCE_STATES) },
        { name: "new_state", type: makeEnum("NewSourceState", SOURCE_STATES) },
        { name: "reason_code", type: "string" },
        {
          name: "reason_detail",
          type: { type: "map", values: ["null", "string", "double", "long", "boolean"] },
          default: {},
        },
        { name: "effective_at", type: "string" },
      ],
    }),
  },
  NormalizedObservation: {
    type: "record",
    name: "NormalizedObservationEvent",
    namespace: "sentinel.v2.truth",
    doc: "Normalized sensor observations with explicit source-state labeling.",
    fields: makeEnvelopeFields("normalized_observation", observationPayloadSchema()),
  },
  IdentityClaim: {
    type: "record",
    name: "IdentityClaimEvent",
    namespace: "sentinel.v2.truth",
    doc: "Auditable vessel identity claims produced by exact matching only.",
    fields: makeEnvelopeFields("identity_claim", {
      type: "record",
      name: "IdentityClaimPayload",
      fields: [
        uuidField("vessel_identity_claim_id", "Identity claim identifier."),
        uuidField("vessel_id", "Vessel identifier."),
        { name: "claim_type", type: "string" },
        { name: "claim_value", type: "string" },
        { name: "confidence", type: "double" },
        { name: "asserted_at", type: "string" },
        { name: "basis_artifact_ids", type: { type: "array", items: "string" } },
        { name: "match_method", type: "string" },
      ],
    }),
  },
  FusedTrackUpdate: {
    type: "record",
    name: "FusedTrackUpdateEvent",
    namespace: "sentinel.v2.truth",
    doc: "Deterministic fused-track snapshots for operator and rule-engine use.",
    fields: makeEnvelopeFields("fused_track", {
      type: "record",
      name: "FusedTrackUpdatePayload",
      fields: [
        uuidField("fused_track_id", "Fused track identifier."),
        uuidField("vessel_id", "Vessel identifier."),
        { name: "track_window_start", type: "string" },
        { name: "track_window_end", type: "string" },
        { name: "current_state", type: makeEnum("FusedTrackState", SOURCE_STATES) },
        {
          name: "last_known_position",
          type: {
            type: "record",
            name: "TrackPosition",
            fields: [
              { name: "lat", type: nullable("double"), default: null },
              { name: "lon", type: nullable("double"), default: null },
            ],
          },
        },
        { name: "last_speed_knots", type: nullable("double"), default: null },
        { name: "last_heading_deg", type: nullable("double"), default: null },
        { name: "quality_score", type: "double" },
        { name: "supporting_observation_ids", type: { type: "array", items: "string" } },
        {
          name: "track_stats",
          type: {
            type: "record",
            name: "TrackStats",
            fields: [
              { name: "observation_count", type: "int" },
              { name: "max_gap_seconds", type: "long" },
              { name: "modal_source_instance_ids", type: { type: "array", items: "string" } },
            ],
          },
        },
      ],
    }),
  },
  RuleExecution: {
    type: "record",
    name: "RuleExecutionEvent",
    namespace: "sentinel.v2.detect",
    doc: "Rule execution coverage events for matched and non-matched evaluations.",
    fields: makeEnvelopeFields("rule_execution", {
      type: "record",
      name: "RuleExecutionPayload",
      fields: [
        uuidField("rule_execution_id", "Rule execution identifier."),
        uuidField("rule_id", "Rule identifier."),
        { name: "rule_key", type: "string" },
        uuidField("vessel_id", "Vessel identifier."),
        { name: "window_start", type: "string" },
        { name: "window_end", type: "string" },
        { name: "execution_outcome", type: "string" },
        { name: "input_artifact_ids", type: { type: "array", items: "string" } },
        {
          name: "parameters",
          type: { type: "map", values: ["null", "string", "double", "long", "boolean"] },
          default: {},
        },
      ],
    }),
  },
  DeterministicFinding: {
    type: "record",
    name: "DeterministicFindingEvent",
    namespace: "sentinel.v2.detect",
    doc: "Deterministic rule findings safe for operator alerting.",
    fields: makeEnvelopeFields("finding", findingPayloadSchema()),
  },
  AlertRaised: {
    type: "record",
    name: "AlertRaisedEvent",
    namespace: "sentinel.v2.ops",
    doc: "Operator-visible alert object derived from deterministic findings.",
    fields: makeEnvelopeFields("alert", {
      type: "record",
      name: "AlertRaisedPayload",
      fields: [
        uuidField("alert_id", "Alert identifier."),
        uuidField("finding_id", "Backing finding identifier."),
        { name: "alert_key", type: "string" },
        { name: "priority", type: "int" },
        { name: "confidence", type: "double" },
        { name: "data_freshness_ms", type: "long" },
        { name: "source_state", type: makeEnum("AlertSourceState", SOURCE_STATES) },
        { name: "status", type: "string" },
        { name: "opened_at", type: "string" },
        { name: "evidence_artifact_ids", type: { type: "array", items: "string" } },
      ],
    }),
  },
  LlmSummaryRequested: {
    type: "record",
    name: "LlmSummaryRequestedEvent",
    namespace: "sentinel.v2.ops",
    doc: "Strictly bounded summary request over deterministic evidence.",
    fields: makeEnvelopeFields("operator_action", {
      type: "record",
      name: "LlmSummaryRequestedPayload",
      fields: [
        uuidField("alert_id", "Alert identifier."),
        { name: "allowed_claim_types", type: { type: "array", items: "string" } },
        { name: "forbidden_claim_types", type: { type: "array", items: "string" } },
        { name: "evidence_artifact_ids", type: { type: "array", items: "string" } },
      ],
    }),
  },
  LlmSummaryPublished: {
    type: "record",
    name: "LlmSummaryPublishedEvent",
    namespace: "sentinel.v2.ops",
    doc: "Citation-verified summary publication safe for operator display.",
    fields: makeEnvelopeFields("llm_summary", {
      type: "record",
      name: "LlmSummaryPublishedPayload",
      fields: [
        uuidField("llm_summary_id", "Summary identifier."),
        uuidField("alert_id", "Alert identifier."),
        { name: "model_name", type: "string" },
        { name: "grounded", type: "boolean" },
        { name: "summary_text", type: "string" },
        {
          name: "citations",
          type: {
            type: "array",
            items: {
              type: "record",
              name: "LlmCitation",
              fields: [
                { name: "citation_id", type: "string" },
                uuidField("artifact_id", "Cited artifact identifier."),
                { name: "span_start", type: "int" },
                { name: "span_end", type: "int" },
              ],
            },
          },
        },
      ],
    }),
  },
}

function isUuid(value) {
  return typeof value === "string" && UUID_PATTERN.test(value)
}

function isIsoString(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
}

function validateCoreEnvelope(event, tenantContext = {}) {
  const errors = []
  const allowSimulated = Boolean(tenantContext.allowSimulated)
  const tenantMode = tenantContext.tenantMode || "operational"

  if (!event || typeof event !== "object") return ["Event must be an object."]

  for (const field of ["event_id", "tenant_id", "artifact_id", "transformation_run_id", "trace_id"]) {
    if (!isUuid(event[field])) errors.push(`${field} must be a valid UUID.`)
  }
  if (!EVENT_TYPES.includes(event.event_type)) errors.push("event_type must be approved.")
  if (!Number.isInteger(event.event_version) || event.event_version < 1) errors.push("event_version must be a positive integer.")
  if (!ARTIFACT_KINDS.includes(event.artifact_kind)) errors.push("artifact_kind must be valid.")
  if (!Array.isArray(event.parent_artifact_ids) || event.parent_artifact_ids.some((id) => !isUuid(id))) {
    errors.push("parent_artifact_ids must contain valid UUIDs.")
  }
  if (!SOURCE_STATES.includes(event.source_state)) errors.push("source_state must be declared explicitly.")
  if (tenantMode === "operational" && event.source_state === "simulated" && !allowSimulated) {
    errors.push("simulated events are forbidden for operational tenants.")
  }
  if (!event.partition_key || typeof event.partition_key !== "string") errors.push("partition_key is required.")
  if (!event.classification || typeof event.classification !== "string") errors.push("classification is required.")
  if (!isIsoString(event.occurred_at) || !isIsoString(event.produced_at)) errors.push("occurred_at and produced_at must be ISO8601.")
  if (event.supersedes_artifact_id !== null && event.supersedes_artifact_id !== undefined && !isUuid(event.supersedes_artifact_id)) {
    errors.push("supersedes_artifact_id must be null or a UUID.")
  }
  if (!("payload" in event)) errors.push("payload is required.")

  return errors
}

const PAYLOAD_VALIDATORS = {
  SourceStatusChanged(payload) {
    const errors = []
    if (!isUuid(payload?.source_instance_id)) errors.push("payload.source_instance_id must be a UUID.")
    if (!isUuid(payload?.ingestion_run_id)) errors.push("payload.ingestion_run_id must be a UUID.")
    if (!SOURCE_STATES.includes(payload?.previous_state)) errors.push("payload.previous_state must be valid.")
    if (!SOURCE_STATES.includes(payload?.new_state)) errors.push("payload.new_state must be valid.")
    if (typeof payload?.reason_code !== "string" || !payload.reason_code) errors.push("payload.reason_code is required.")
    if (!isIsoString(payload?.effective_at)) errors.push("payload.effective_at must be ISO8601.")
    return errors
  },
  NormalizedObservation(payload) {
    const errors = []
    if (!isUuid(payload?.observation_id)) errors.push("payload.observation_id must be a UUID.")
    if (!isUuid(payload?.source_instance_id)) errors.push("payload.source_instance_id must be a UUID.")
    if (!isUuid(payload?.source_message_id)) errors.push("payload.source_message_id must be a UUID.")
    if (!isUuid(payload?.vessel_id)) errors.push("payload.vessel_id must be a UUID.")
    if (!isIsoString(payload?.observed_at) || !isIsoString(payload?.ingested_at)) errors.push("payload times must be ISO8601.")
    if (!SOURCE_STATES.includes(payload?.source_state)) errors.push("payload.source_state must be valid.")
    const lat = payload?.kinematics?.lat
    const lon = payload?.kinematics?.lon
    if (payload?.source_state !== "unavailable" && (typeof lat !== "number" || typeof lon !== "number")) {
      errors.push("coordinates are mandatory unless payload.source_state is unavailable.")
    }
    if (!payload?.quality || typeof payload.quality.freshness_ms !== "number") errors.push("payload.quality.freshness_ms is required.")
    if (!payload?.provenance?.payload_hash || typeof payload.provenance.payload_hash !== "string") errors.push("payload.provenance.payload_hash is required.")
    return errors
  },
  IdentityClaim(payload) {
    const errors = []
    if (!isUuid(payload?.vessel_identity_claim_id)) errors.push("payload.vessel_identity_claim_id must be a UUID.")
    if (!isUuid(payload?.vessel_id)) errors.push("payload.vessel_id must be a UUID.")
    if (typeof payload?.claim_type !== "string" || !payload.claim_type) errors.push("payload.claim_type is required.")
    if (typeof payload?.claim_value !== "string" || !payload.claim_value) errors.push("payload.claim_value is required.")
    if (typeof payload?.confidence !== "number") errors.push("payload.confidence is required.")
    if (!isIsoString(payload?.asserted_at)) errors.push("payload.asserted_at must be ISO8601.")
    if (!Array.isArray(payload?.basis_artifact_ids) || payload.basis_artifact_ids.some((id) => !isUuid(id))) {
      errors.push("payload.basis_artifact_ids must contain UUIDs.")
    }
    return errors
  },
  FusedTrackUpdate(payload) {
    const errors = []
    if (!isUuid(payload?.fused_track_id)) errors.push("payload.fused_track_id must be a UUID.")
    if (!isUuid(payload?.vessel_id)) errors.push("payload.vessel_id must be a UUID.")
    if (!isIsoString(payload?.track_window_start) || !isIsoString(payload?.track_window_end)) errors.push("payload track window must be ISO8601.")
    if (!SOURCE_STATES.includes(payload?.current_state)) errors.push("payload.current_state must be valid.")
    if (typeof payload?.quality_score !== "number") errors.push("payload.quality_score is required.")
    if (!Array.isArray(payload?.supporting_observation_ids) || payload.supporting_observation_ids.some((id) => !isUuid(id))) {
      errors.push("payload.supporting_observation_ids must contain UUIDs.")
    }
    return errors
  },
  RuleExecution(payload) {
    const errors = []
    if (!isUuid(payload?.rule_execution_id)) errors.push("payload.rule_execution_id must be a UUID.")
    if (!isUuid(payload?.rule_id)) errors.push("payload.rule_id must be a UUID.")
    if (!isUuid(payload?.vessel_id)) errors.push("payload.vessel_id must be a UUID.")
    if (!isIsoString(payload?.window_start) || !isIsoString(payload?.window_end)) errors.push("payload rule window must be ISO8601.")
    if (!Array.isArray(payload?.input_artifact_ids) || payload.input_artifact_ids.some((id) => !isUuid(id))) {
      errors.push("payload.input_artifact_ids must contain UUIDs.")
    }
    return errors
  },
  DeterministicFinding(payload) {
    const errors = []
    if (!isUuid(payload?.finding_id)) errors.push("payload.finding_id must be a UUID.")
    if (!isUuid(payload?.rule_execution_id)) errors.push("payload.rule_execution_id must be a UUID.")
    if (!isUuid(payload?.vessel_id)) errors.push("payload.vessel_id must be a UUID.")
    if (!SOURCE_STATES.includes(payload?.source_state)) errors.push("payload.source_state must be valid.")
    if (typeof payload?.deterministic_score !== "number") errors.push("payload.deterministic_score is required.")
    if (typeof payload?.confidence !== "number") errors.push("payload.confidence is required.")
    if (!Array.isArray(payload?.evidence_artifact_ids) || payload.evidence_artifact_ids.some((id) => !isUuid(id))) {
      errors.push("payload.evidence_artifact_ids must contain UUIDs.")
    }
    return errors
  },
  AlertRaised(payload) {
    const errors = []
    if (!isUuid(payload?.alert_id)) errors.push("payload.alert_id must be a UUID.")
    if (!isUuid(payload?.finding_id)) errors.push("payload.finding_id must be a UUID.")
    if (typeof payload?.priority !== "number") errors.push("payload.priority is required.")
    if (typeof payload?.confidence !== "number") errors.push("payload.confidence is required.")
    if (!SOURCE_STATES.includes(payload?.source_state)) errors.push("payload.source_state must be valid.")
    if (!Array.isArray(payload?.evidence_artifact_ids) || payload.evidence_artifact_ids.some((id) => !isUuid(id))) {
      errors.push("payload.evidence_artifact_ids must contain UUIDs.")
    }
    return errors
  },
  LlmSummaryRequested(payload) {
    const errors = []
    if (!isUuid(payload?.alert_id)) errors.push("payload.alert_id must be a UUID.")
    if (!Array.isArray(payload?.allowed_claim_types)) errors.push("payload.allowed_claim_types must be an array.")
    if (!Array.isArray(payload?.forbidden_claim_types)) errors.push("payload.forbidden_claim_types must be an array.")
    if (!Array.isArray(payload?.evidence_artifact_ids) || payload.evidence_artifact_ids.some((id) => !isUuid(id))) {
      errors.push("payload.evidence_artifact_ids must contain UUIDs.")
    }
    return errors
  },
  LlmSummaryPublished(payload) {
    const errors = []
    if (!isUuid(payload?.llm_summary_id)) errors.push("payload.llm_summary_id must be a UUID.")
    if (!isUuid(payload?.alert_id)) errors.push("payload.alert_id must be a UUID.")
    if (typeof payload?.model_name !== "string" || !payload.model_name) errors.push("payload.model_name is required.")
    if (typeof payload?.grounded !== "boolean") errors.push("payload.grounded must be boolean.")
    if (typeof payload?.summary_text !== "string" || !payload.summary_text) errors.push("payload.summary_text is required.")
    if (!Array.isArray(payload?.citations) || payload.citations.length === 0) {
      errors.push("payload.citations must be a non-empty array.")
    } else {
      for (const citation of payload.citations) {
        if (!isUuid(citation?.artifact_id)) errors.push("payload.citations[*].artifact_id must be a UUID.")
        if (!Number.isInteger(citation?.span_start) || !Number.isInteger(citation?.span_end)) {
          errors.push("payload.citations[*].span_start and span_end must be integers.")
        }
      }
    }
    return errors
  },
}

export function validateEvent(event, tenantContext = {}) {
  const errors = validateCoreEnvelope(event, tenantContext)
  if (errors.length > 0) return { valid: false, errors }

  const payloadValidator = PAYLOAD_VALIDATORS[event.event_type]
  if (!payloadValidator) return { valid: false, errors: [`No payload validator registered for ${event.event_type}.`] }

  const payloadErrors = payloadValidator(event.payload)
  return { valid: payloadErrors.length === 0, errors: payloadErrors }
}

export function assertEvent(event, tenantContext = {}) {
  const result = validateEvent(event, tenantContext)
  if (!result.valid) {
    const error = new Error(`Invalid ${event?.event_type || "event"}: ${result.errors.join("; ")}`)
    error.validationErrors = result.errors
    throw error
  }
  return event
}

export function buildEventEnvelope({
  eventType,
  eventVersion = 1,
  tenantId,
  artifactId,
  artifactKind,
  parentArtifactIds = [],
  transformationRunId,
  traceId,
  partitionKey,
  classification = "restricted",
  sourceState,
  occurredAt,
  producedAt = new Date().toISOString(),
  supersedesArtifactId = null,
  payload,
}) {
  return {
    event_id: randomUUID(),
    event_type: eventType,
    event_version: eventVersion,
    tenant_id: tenantId,
    artifact_id: artifactId,
    artifact_kind: artifactKind,
    parent_artifact_ids: parentArtifactIds,
    transformation_run_id: transformationRunId,
    trace_id: traceId,
    partition_key: partitionKey,
    classification,
    source_state: sourceState,
    occurred_at: occurredAt,
    produced_at: producedAt,
    supersedes_artifact_id: supersedesArtifactId,
    payload,
  }
}
