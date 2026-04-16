// ─── Anomaly Scoring Engine ────────────────────────────────────────────────
// Weighted multi-factor scoring that runs BEFORE the reconciler agent.
// Produces a preliminary anomaly score (0–1) for every vessel on every update.

import type { ReconciliationOutput } from "@/types/dual-engine"
import type { Vessel, GeoPosition } from "@/types/vessel"

// ─── Haversine ───────────────────────────────────────────────────────────────

/** Great-circle distance in kilometres between two lat/lng points. */
export function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371 // earth radius km
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/** Overload accepting GeoPosition [lng, lat] tuples. */
export function haversineDistancePos(a: GeoPosition, b: GeoPosition): number {
  return haversineDistance(a[1], a[0], b[1], b[0])
}

// ─── High-Risk Zone Centres ──────────────────────────────────────────────────

interface RiskZone {
  name: string
  center: GeoPosition // [lng, lat]
  radiusKm: number
  weight: number // 0–1 peak risk at centre
}

const RISK_ZONES: RiskZone[] = [
  { name: "Strait of Hormuz", center: [56.25, 26.3], radiusKm: 140, weight: 1.0 },
  { name: "Gulf of Guinea", center: [3.5, 4.0], radiusKm: 300, weight: 0.9 },
  { name: "Malacca Strait", center: [101.5, 2.5], radiusKm: 200, weight: 0.85 },
  { name: "Caribbean", center: [-68.0, 14.5], radiusKm: 500, weight: 0.7 },
  { name: "Persian Gulf", center: [51.5, 27.0], radiusKm: 250, weight: 0.8 },
  { name: "East Mediterranean", center: [33.0, 34.5], radiusKm: 300, weight: 0.65 },
]

/** Returns the maximum zone risk (0–1) for a given position. */
export function lookupZoneRisk(lat: number, lng: number): number {
  let maxRisk = 0
  for (const zone of RISK_ZONES) {
    const dist = haversineDistance(lat, lng, zone.center[1], zone.center[0])
    if (dist < zone.radiusKm) {
      const proximity = 1 - dist / zone.radiusKm
      maxRisk = Math.max(maxRisk, proximity * zone.weight)
    }
  }
  return maxRisk
}

/** Returns the name of the closest risk zone, or "Other". */
export function closestZoneName(lat: number, lng: number): string {
  let best = "Other"
  let bestDist = Infinity
  for (const zone of RISK_ZONES) {
    const dist = haversineDistance(lat, lng, zone.center[1], zone.center[0])
    if (dist < zone.radiusKm && dist < bestDist) {
      bestDist = dist
      best = zone.name
    }
  }
  return best
}

// ─── Individual Factor Scoring ───────────────────────────────────────────────

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}

export function scoreSignalGap(lastSeenMs: number): number {
  const gapMinutes = Math.max(0, (Date.now() - lastSeenMs) / 60_000)
  if (gapMinutes < 5) return 0.0
  if (gapMinutes < 15) return 0.2
  if (gapMinutes < 30) return 0.5
  if (gapMinutes < 60) return 0.75
  return 1.0
}

export function scoreSpeedAnomaly(
  vessel: Vessel,
  history: Vessel[],
): number {
  if (history.length < 2) return 0
  const prev = history[history.length - 1]
  const distKm = haversineDistancePos(vessel.position, prev.position)
  const dtHours = Math.max(
    0.001,
    (vessel.lastSeen - prev.lastSeen) / 3_600_000,
  )
  const impliedSpeedKts = distKm / 1.852 / dtHours
  if (impliedSpeedKts > 60) return 1.0 // teleportation
  if (impliedSpeedKts > 35) return 0.7 // physically improbable
  if (impliedSpeedKts > 25) return 0.3 // suspicious for cargo
  return 0
}

export function scoreHeadingDeviation(
  vessel: Vessel,
  history: Vessel[],
): number {
  if (history.length < 2) return 0
  const prev = history[history.length - 1]
  // Expected heading from prev → current position
  const dLng = vessel.position[0] - prev.position[0]
  const dLat = vessel.position[1] - prev.position[1]
  const expectedHeading =
    ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360
  const actualHeading = vessel.heading
  const delta = Math.abs(expectedHeading - actualHeading)
  const normalised = delta > 180 ? 360 - delta : delta
  return clamp01(normalised / 90) // >90° divergence = 1.0
}

export function scoreEngineDisagreement(
  reconciliation: ReconciliationOutput,
): number {
  if (reconciliation.flags.includes("DARK_CONFIRMED")) return 1.0
  if (reconciliation.flags.includes("TELEPORTATION_DETECTED")) return 0.95
  if (reconciliation.flags.includes("SIGNAL_GHOST")) return 0.8
  if (reconciliation.flags.includes("POSITION_MISMATCH")) return 0.5
  return clamp01(1 - reconciliation.confidence)
}

// ─── Composite Scoring ───────────────────────────────────────────────────────

const WEIGHTS = {
  signalGap: 0.30,
  speedAnomaly: 0.20,
  zoneRisk: 0.15,
  headingDeviation: 0.10,
  engineDisagreement: 0.15,
  historicalFlags: 0.10,
} as const

export interface AnomalyBreakdown {
  signalGap: number
  speedAnomaly: number
  zoneRisk: number
  headingDeviation: number
  engineDisagreement: number
  historicalFlags: number
  total: number
}

/**
 * Computes a weighted anomaly score (0–1).
 * Call this on every incoming vessel position update.
 */
export function computeAnomalyScore(
  vessel: Vessel,
  history: Vessel[],
  zoneRisk: number,
  reconciliation?: ReconciliationOutput,
): AnomalyBreakdown {
  const scores = {
    signalGap: scoreSignalGap(vessel.lastSeen),
    speedAnomaly: scoreSpeedAnomaly(vessel, history),
    zoneRisk,
    headingDeviation: scoreHeadingDeviation(vessel, history),
    engineDisagreement: reconciliation
      ? scoreEngineDisagreement(reconciliation)
      : 0,
    historicalFlags: clamp01(vessel.darkEvents.length / 8),
  }

  const total = Object.entries(WEIGHTS).reduce(
    (sum, [key, weight]) =>
      sum + scores[key as keyof typeof scores] * weight,
    0,
  )

  return { ...scores, total: clamp01(total) }
}
