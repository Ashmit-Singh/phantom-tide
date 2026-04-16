export const RULE_ENGINE_RUNTIME = {
  ingestPath: "Authenticated HTTP ingest worker",
  stateStore: "Authoritative append-only artifact store",
  clustering: "Server-side spatial grid buckets",
}

export const RULE_ENGINE_BOUNDARIES = {
  allowed: [
    "Deterministic arithmetic",
    "Geodesic distance",
    "Spatial intersections",
    "Windowed timers",
    "Exact joins",
    "Policy thresholds from versioned config",
  ],
  forbidden: [
    "AI-assisted scoring",
    "Heuristic default fills",
    "Fuzzy watchlist matching in the operational auto-alert path",
    "Silent extrapolation during feed loss",
    "Model-derived confidence on operational findings",
  ],
}

export const DETERMINISTIC_CONFIDENCE_MODEL = {
  formula:
    "confidence = source_integrity_weight * observation_completeness_weight * temporal_continuity_weight * geometry_precision_weight",
  inputs: [
    "source_integrity_weight",
    "observation_completeness_weight",
    "temporal_continuity_weight",
    "geometry_precision_weight",
  ],
  examples: [
    {
      case: "Exact watchlist hit with signed source and exact IMO match",
      confidence: 0.99,
    },
    {
      case: "STS finding with degraded speed telemetry",
      confidence: 0.82,
    },
    {
      case: "AIS gap during partial regional feed degradation",
      confidence: 0,
      note: "No dark-activity finding should be emitted. Only degraded vessel state and source outage visibility.",
    },
  ],
}

export function calculateDeterministicConfidence({
  sourceIntegrityWeight,
  observationCompletenessWeight,
  temporalContinuityWeight,
  geometryPrecisionWeight,
}) {
  const inputs = [
    sourceIntegrityWeight,
    observationCompletenessWeight,
    temporalContinuityWeight,
    geometryPrecisionWeight,
  ]

  if (inputs.some((value) => typeof value !== "number" || value < 0 || value > 1)) {
    throw new Error("All deterministic confidence weights must be numbers between 0 and 1.")
  }

  return Number(
    (
      sourceIntegrityWeight *
      observationCompletenessWeight *
      temporalContinuityWeight *
      geometryPrecisionWeight
    ).toFixed(4),
  )
}

export const DETERMINISTIC_RULES = [
  {
    ruleKey: "ais_gap_v1",
    ruleName: "AIS Gap / Dark Activity",
    intent: "Detect likely intentional AIS silence outside benign contexts.",
    engine: "Ingest worker timer checks",
    inputs: [
      "Latest NormalizedObservation for vessel",
      "Latest FusedTrackUpdate",
      "Vessel class",
      "Safe anchorage polygons",
      "Port or anchorage state",
      "AIS source health",
    ],
    eligibility: [
      "vessel_type IN ('cargo', 'tanker', 'fishing')",
      "Latest AIS feed state is not unavailable platform-wide",
      "Vessel not already in-port or inside approved anchorage state",
    ],
    logic: [
      "gap_minutes = now() - last_validated_ais_observed_at",
      "MATCH if gap_minutes > 240",
      "AND last_known_position NOT within safe_anchorage_polygon",
      "AND vessel not in declared_port_stay",
      "AND source_instance not marked unavailable for systemic outage",
    ],
    severity: "HIGH",
    evidence: [
      "Last validated AIS observation artifact",
      "Current fused track artifact",
      "Safe anchorage geofence version artifact",
    ],
    outputParameters: {
      gap_minutes: 247,
      last_valid_observation_id: "uuid",
      outside_safe_anchorage: true,
    },
    nonNegotiable: [
      "Never infer hidden movement.",
      "Never create dark-activity findings from simulated or unavailable telemetry.",
    ],
  },
  {
    ruleKey: "kinematic_spoofing_v1",
    ruleName: "Kinematic Spoofing / Physics Violation",
    intent: "Catch impossible motion or identity collision.",
    engine: "Ingest worker kinematic validator",
    inputs: [
      "Ordered validated observations for same vessel_id",
      "Vessel class performance profile",
      "Optional twin-track identity collision check by MMSI or IMO",
    ],
    logic: [
      "distance_nm = geodesic_distance(A, B)",
      "delta_minutes = minutes_between(A.observed_at, B.observed_at)",
      "implied_speed_knots = distance_nm / (delta_minutes / 60)",
      "MATCH if implied_speed_knots > 50",
      "OR distance_nm > 500 AND delta_minutes < 10",
      "OR same MMSI appears at separation > 50nm within 5 minutes",
    ],
    severity: "CRITICAL",
    evidence: [
      "Both conflicting observations",
      "Derived speed computation",
      "Vessel performance profile version used",
    ],
    outputParameters: {
      distance_nm: 534.2,
      delta_minutes: 8,
      implied_speed_knots: 4006.5,
      conflicting_observation_ids: ["uuidA", "uuidB"],
    },
    suppressions: [
      "No suppressions for commercial traffic.",
      "Military or fast-craft thresholds may be policy-configured if the config hash is captured in provenance.",
    ],
  },
  {
    ruleKey: "sts_rendezvous_v1",
    ruleName: "Ship-to-Ship Rendezvous / STS Transfer Suspected",
    intent: "Detect prolonged close-proximity low-speed interaction.",
    engine: "Server-side spatial bucket correlation",
    inputs: [
      "Active fused tracks",
      "Track points over rolling 1h window",
      "Watchlist hit table",
      "Exclusion zones for legal STS terminals",
    ],
    spatialLogic: "ST_DWithin(v1.geom::geography, v2.geom::geography, 500)",
    temporalLogic: [
      "distance <= 500m",
      "vessel_1.sog_knots < 2.0 AND vessel_2.sog_knots < 2.0",
      "condition sustained for >= 60 minutes",
      "location NOT within approved_sts_zone",
    ],
    severity: {
      default: "HIGH",
      elevated: "CRITICAL if either vessel has an exact watchlist hit",
    },
    evidence: [
      "Both fused tracks",
      "Start and end track points",
      "Watchlist hit artifact if present",
      "Approved STS zone geofence version",
    ],
    outputParameters: {
      partner_vessel_id: "uuid",
      min_distance_meters: 112,
      sustained_duration_minutes: 84,
      avg_speed_vessel_1: 0.8,
      avg_speed_vessel_2: 1.1,
      inside_approved_sts_zone: false,
    },
    scaleNote:
      "Pre-filter candidates by server-side spatial cells, then perform exact distance checks. Never do O(n²) full-fleet scans.",
  },
  {
    ruleKey: "watchlist_match_v1",
    ruleName: "Watchlist / Sanctions Match",
    intent: "Detect exact sanctioned entity presence.",
    engine: "Deterministic exact-identifier join",
    inputs: [
      "Identity claims",
      "intel.watchlist_entities",
      "Approved exact identifiers only",
    ],
    logic: [
      "MATCH if identity_claim.claim_type IN ('imo', 'mmsi', 'callsign')",
      "AND claim_value exactly equals watchlist entity reference",
      "AND watchlist source is active and effective",
    ],
    severity: "CRITICAL",
    evidence: [
      "Identity claim artifact",
      "Watchlist source/version artifact",
      "Matched entity artifact",
    ],
    outputParameters: {
      match_basis: "imo_exact",
      matched_value: "9234567",
      watchlist_source: "OFAC_SDN_2026_04_15",
    },
    hardConstraint:
      "No fuzzy matching in the operational path. Fuzzy search is analyst tooling only.",
  },
  {
    ruleKey: "eez_incursion_v1",
    ruleName: "EEZ Incursion",
    intent: "Detect unauthorized presence in restricted zones.",
    engine: "Deterministic zone intersection service",
    inputs: [
      "Fused track last position",
      "EEZ / restricted area polygons",
      "Vessel authorization registry",
    ],
    logic: [
      "ST_Intersects(last_position, restricted_polygon)",
      "MATCH if inside restricted polygon",
      "AND vessel lacks authorization record",
      "AND dwell_time >= configured threshold",
    ],
    severity: "HIGH or CRITICAL depending on zone policy",
    evidence: [
      "Fused track artifact",
      "Polygon version artifact",
      "Authorization lookup artifact or explicit absence record",
    ],
  },
  {
    ruleKey: "loitering_v1",
    ruleName: "Loitering",
    intent: "Detect suspicious lingering outside ports and anchorages.",
    engine: "Windowed ingest-worker evaluation",
    logic: [
      "speed < 2 knots",
      "vessel remains within 1nm radius",
      "duration >= 3 hours",
      "not inside port polygon",
      "not inside safe anchorage polygon",
    ],
    severity: {
      default: "MEDIUM",
      elevated: "HIGH if combined with watchlist hit or dark history",
    },
    evidence: [
      "Windowed track points",
      "Port polygon artifact",
      "Anchorage polygon artifact",
    ],
  },
]

export const REPLAY_AND_AUDIT_REQUIREMENTS = [
  "Every consumer that materializes state must be replayable from raw_messages, versioned rule configs, transformation run metadata, and append-only events only.",
  "No hidden cache-only decisions.",
  "No UI-only derived severity.",
  "No mutable current truth without reconstructable lineage.",
]
