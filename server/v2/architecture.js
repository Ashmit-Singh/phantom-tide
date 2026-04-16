export const V2_MERMAID_DIAGRAM = `flowchart LR
  subgraph Sources["External Sources"]
    AIS["Authenticated AIS / sensor ingest"]
    FEED["Authoritative HTTP ingest"]
  end

  subgraph Edge["Ingestion Edge"]
    VALID["Schema + signature + time validation"]
    AUTH["JWT auth + tenant binding"]
    INGEST["Ingest worker"]
  end

  subgraph Storage["Authoritative Storage"]
    RAW["Object store: raw payload blobs"]
    LEDGER["Authoritative append-only artifact store"]
    AUDIT["Immutable audit ledger"]
  end

  subgraph Core["Deterministic Core Services"]
    NORM["Normalization"]
    STATE["Vessel state writer"]
    RULES["Deterministic alert rules"]
    PACK["Boarding package builder"]
  end

  subgraph Ops["Platform Control Plane"]
    RBAC["JWT RBAC + tenant scoping"]
    REPLAY["Ledger-backed replay"]
    OBS["Structured logging + readiness"]
  end

  subgraph AI["Contained AI Layer"]
    LLM["LLM Summarizer"]
    CITE["Citation Verifier"]
  end

  subgraph UI["Operator Experience"]
    API["Query API / GraphQL / REST"]
    WS["Realtime Push / SSE / WS"]
    ANALYST["Analyst UI"]
  end

  AIS --> AUTH
  FEED --> AUTH
  AUTH --> VALID
  VALID --> INGEST
  INGEST --> RAW
  INGEST --> LEDGER
  INGEST --> NORM
  NORM --> STATE
  STATE --> RULES
  RULES --> LEDGER
  RULES --> AUDIT
  LEDGER --> PACK
  PACK --> LLM
  LLM --> CITE
  CITE --> LEDGER
  RBAC --> API
  REPLAY --> API
  OBS --> API
  LEDGER --> API
  AUDIT --> API
  API --> WS
  API --> ANALYST
  WS --> ANALYST`

export const V2_DEPLOYMENT_NOTES = [
  "Authenticated HTTP ingest writes artifact UUIDs and raw payload hashes before any downstream processing.",
  "Object storage holds immutable raw payload blobs addressed by artifact UUID.",
  "Operational mode fails closed on missing auth, feed loss, or schema validation failure.",
  "Demo paths must remain isolated from operational tenants.",
]

export const V2_HARD_RULES = [
  "No silent fallback from validated to heuristic or inferred truth.",
  "Simulated data is rejected for operational tenants unless explicitly authorized.",
  "LLM output cannot create or modify findings, alerts, watchlist hits, identity claims, or fused tracks.",
  "Operator-facing confidence must derive only from deterministic evidence quality.",
  "Every operator-visible alert must be traceable to raw source evidence through prov.artifact_edges.",
]

export const V2_ARCHITECTURE_SUMMARY = {
  name: "SENTINEL V2",
  mode: "server-authoritative, append-only, evidence-first",
  principles: [
    "Deterministic detection",
    "Immutable provenance",
    "Explicit source state",
    "Strict AI containment",
    "Replayable system state",
  ],
  deploymentNotes: V2_DEPLOYMENT_NOTES,
  hardRules: V2_HARD_RULES,
  mermaid: V2_MERMAID_DIAGRAM,
}
