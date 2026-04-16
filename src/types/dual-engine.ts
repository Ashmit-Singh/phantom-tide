// ─── Dual-Engine Data Pipeline Types ───────────────────────────────────────
// Types for AISstream ingestion, ground truth verification, and AI reconciliation.

import type { Vessel } from "./vessel"

// ─── AISstream Message Types ─────────────────────────────────────────────────

export type AISStreamMessageType =
  | "PositionReport"
  | "ShipStaticData"
  | "StandardSearchAndRescueAircraftReport"

export interface AISStreamMessage {
  MessageType: AISStreamMessageType
  MetaData: {
    MMSI: number
    ShipName: string
    latitude: number
    longitude: number
    time_utc: string
  }
  Message: {
    PositionReport?: {
      Cog: number
      Sog: number
      NavigationalStatus: number
      TrueHeading: number
    }
    ShipStaticData?: {
      ImoNumber: number
      CallSign: string
      Type: number
      Destination: string
    }
  }
}

// ─── Ground Truth Types ──────────────────────────────────────────────────────

export type GroundTruthProvider =
  | "vesselfinder"
  | "marinetraffic"
  | "opensea_static"
  | "mock"

export interface GroundTruthConfig {
  provider: GroundTruthProvider
  apiKey: string
  pollIntervalMs: number // 30_000 minimum to respect rate limits
}

export interface GroundTruthVessel {
  mmsi: string
  lat: number
  lng: number
  speed: number
  heading: number
  timestamp: string
  source: GroundTruthProvider
  raw: Record<string, unknown> // preserve original for agent inspection
}

// ─── Reconciler Agent Types ──────────────────────────────────────────────────

export interface Discrepancy {
  field: string
  engine1_value: unknown
  engine2_value: unknown
  delta: number
}

export type ReconciliationFlag =
  | "POSITION_MISMATCH"
  | "SPEED_ANOMALY"
  | "HEADING_DIVERGENCE"
  | "SIGNAL_GHOST"
  | "GROUND_TRUTH_ONLY"
  | "DARK_CONFIRMED"
  | "REAPPEARANCE_DETECTED"
  | "TELEPORTATION_DETECTED"

export type VesselStatus = "normal" | "degraded" | "dark"

export interface ReconciliationInput {
  mmsi: string
  vesselName: string
  aisstream: Vessel
  groundTruth: GroundTruthVessel
  historicalPositions: Vessel[]
  timestamp: string
}

export interface ReconciliationOutput {
  verified: boolean
  confidence: number // 0.0–1.0
  anomaly_score: number // FINAL authoritative score (0–1)
  discrepancies: Discrepancy[]
  recommended_status: VesselStatus
  reasoning: string
  flags: ReconciliationFlag[]
}

// ─── Anomaly Scoring Types ───────────────────────────────────────────────────

export interface ScoringInput {
  vessel: Vessel
  history: Vessel[]
  zoneRisk: number // 0–1, from risk-zone lookup
  reconciliation?: ReconciliationOutput
}

export interface ScoringWeights {
  signalGap: number
  speedAnomaly: number
  zoneRisk: number
  headingDeviation: number
  engineDisagreement: number
  historicalFlags: number
}
