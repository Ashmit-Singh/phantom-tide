import type { ReconciliationInput } from "@/types/dual-engine"
import type { NarrativeSummary } from "@/types/narrative"

function confidenceFromPositionDelta(deltaKm: number): NarrativeSummary["confidence_label"] {
  if (deltaKm <= 1) return "HIGH"
  if (deltaKm <= 5) return "MEDIUM"
  return "LOW"
}

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export async function runReconcilerAgent(input: ReconciliationInput): Promise<NarrativeSummary> {
  const deltaKm = haversineDistanceKm(
    input.aisstream.position[1],
    input.aisstream.position[0],
    input.groundTruth.lat,
    input.groundTruth.lng,
  )

  return {
    summary_text: `Narrative reconciliation only. AISstream and secondary source differ by ${deltaKm.toFixed(2)} km for vessel ${input.vesselName} (${input.mmsi}).`,
    generated_at: new Date().toISOString(),
    model_id: "read-only-reconciler",
    artifact_ids_cited: [],
    confidence_label: confidenceFromPositionDelta(deltaKm),
  }
}

const RECONCILER_THRESHOLD = 0.5

export function shouldReconcile(anomalyScore01: number): boolean {
  return anomalyScore01 > RECONCILER_THRESHOLD
}
