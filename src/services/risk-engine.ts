import type { Vessel } from "@/types/vessel"
import type { CorrelationLink, DetectedAnomaly, ReappearancePrediction, RiskFactors, RiskScore } from "@/types/intelligence"

const AIS_GAP_THRESHOLD_MIN = 15
const LOITERING_SPEED_KTS = 2
const LOITERING_WINDOW_MIN = 30
const JUMP_THRESHOLD_KM = 30
const RENDEZVOUS_DISTANCE_KM = 0.5
const RISK_ZONE_CENTER: [number, number] = [56.2, 25.4]
const RISK_ZONE_RADIUS_KM = 140

const WEIGHTS: RiskFactors = {
  ais_gap: 0.22,
  route_deviation: 0.16,
  sanctions: 0.2,
  dark_history: 0.1,
  loitering: 0.1,
  speed_anomaly: 0.1,
  zone_risk: 0.12,
}

export interface VesselIntelSnapshot {
  risk: RiskScore
  anomalies: DetectedAnomaly[]
  prediction: ReappearancePrediction | null
}

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value))
}

function haversineKm(a: [number, number], b: [number, number]) {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b[1] - a[1])
  const dLng = toRad(b[0] - a[0])
  const lat1 = toRad(a[1])
  const lat2 = toRad(b[1])
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}

function normalizeAnomaly(anomaly: number) {
  return anomaly > 1 ? clamp(anomaly / 100) : clamp(anomaly)
}

function computeRiskFactors(vessel: Vessel, now: number): RiskFactors {
  const gapMin = Math.max(0, (now - vessel.lastSeen) / 60_000)
  const historyDistance = vessel.history.length >= 2 ? haversineKm(vessel.history[0], vessel.history[vessel.history.length - 1]) : 0
  const recentLeg = vessel.history.length >= 2 ? haversineKm(vessel.history[vessel.history.length - 2], vessel.history[vessel.history.length - 1]) : 0
  const zoneDistance = haversineKm(vessel.position, RISK_ZONE_CENTER)

  return {
    ais_gap: clamp(gapMin / 90),
    route_deviation: clamp(historyDistance === 0 ? 0 : recentLeg / Math.max(10, historyDistance)),
    sanctions: vessel.flag === "IR" || vessel.flag === "KP" ? 1 : vessel.threatScore > 75 ? 0.8 : 0,
    dark_history: clamp(vessel.darkEvents.length / 8),
    loitering: vessel.speed < LOITERING_SPEED_KTS && gapMin > LOITERING_WINDOW_MIN ? clamp(gapMin / 120) : 0,
    speed_anomaly: clamp(Math.abs(vessel.speed - 14) / 20),
    zone_risk: clamp((RISK_ZONE_RADIUS_KM - zoneDistance) / RISK_ZONE_RADIUS_KM),
  }
}

function computeConfidence(vessel: Vessel, factors: RiskFactors, now: number) {
  const freshness = clamp(1 - (now - vessel.lastSeen) / (3 * 60 * 60 * 1000))
  const aisReliability = vessel.aisStatus === "spoofed" ? 0.35 : vessel.aisStatus === "dark" ? 0.55 : 0.9
  const satelliteGaps = clamp(1 - factors.ais_gap)
  const sanctionsCertainty = factors.sanctions > 0.7 ? 0.95 : 0.7
  return clamp(freshness * 0.35 + aisReliability * 0.25 + satelliteGaps * 0.2 + sanctionsCertainty * 0.2)
}

export function scoreVesselRisk(vessel: Vessel, now = Date.now()): RiskScore {
  const factors = computeRiskFactors(vessel, now)
  const total =
    (factors.ais_gap * WEIGHTS.ais_gap +
      factors.route_deviation * WEIGHTS.route_deviation +
      factors.sanctions * WEIGHTS.sanctions +
      factors.dark_history * WEIGHTS.dark_history +
      factors.loitering * WEIGHTS.loitering +
      factors.speed_anomaly * WEIGHTS.speed_anomaly +
      factors.zone_risk * WEIGHTS.zone_risk +
      normalizeAnomaly(vessel.anomalyScore) * 0.1) /
    1.1

  return {
    total: Math.round(clamp(total) * 100),
    factors,
    confidence: Number(computeConfidence(vessel, factors, now).toFixed(2)),
  }
}

export function detectVesselAnomalies(vessel: Vessel, now = Date.now()): DetectedAnomaly[] {
  const anomalies: DetectedAnomaly[] = []
  const gapMin = (now - vessel.lastSeen) / 60_000
  if (gapMin > AIS_GAP_THRESHOLD_MIN) {
    anomalies.push({ type: "gap", severity: clamp(gapMin / 120), timestamp: now })
  }

  if (vessel.history.length >= 2) {
    const last = vessel.history[vessel.history.length - 1]
    const prev = vessel.history[vessel.history.length - 2]
    const jumpKm = haversineKm(prev, last)
    if (jumpKm > JUMP_THRESHOLD_KM) {
      anomalies.push({ type: "jump", severity: clamp(jumpKm / 120), timestamp: now })
    }
  }

  if (vessel.speed < LOITERING_SPEED_KTS && gapMin > LOITERING_WINDOW_MIN) {
    anomalies.push({ type: "loitering", severity: clamp(gapMin / 180), timestamp: now })
  }

  return anomalies
}

export function predictReappearance(vessel: Vessel, now = Date.now()): ReappearancePrediction | null {
  if (vessel.aisStatus !== "dark") return null
  const hoursDark = Math.max(0, now - vessel.lastSeen) / 3_600_000
  const currentDriftDeg = 6 * hoursDark
  const radiusKm = clamp(vessel.speed * 1.852 * hoursDark + 4, 2, 220)
  return {
    mmsi: vessel.mmsi,
    center: vessel.position,
    radiusKm,
    probableDirection: (vessel.heading + currentDriftDeg) % 360,
    updatedAt: now,
  }
}

/**
 * Spatial grid bucketing for correlation detection.
 * Uses ~0.5° grid cells (matching server-side clusterIdForPoint resolution).
 * Complexity: O(N·K) where K = max vessels per grid cell.
 * NOTE: At 50,000+ vessels this must move server-side entirely.
 */
function gridKeyForPosition(position: [number, number]): string {
  const latBucket = Math.floor((position[1] + 90) * 2)
  const lonBucket = Math.floor((position[0] + 180) * 2)
  return `grid5:${latBucket}:${lonBucket}`
}

function bucketByGrid(vessels: Vessel[]): Map<string, Vessel[]> {
  const buckets = new Map<string, Vessel[]>()
  for (const vessel of vessels) {
    const key = gridKeyForPosition(vessel.position)
    const bucket = buckets.get(key)
    if (bucket) {
      bucket.push(vessel)
    } else {
      buckets.set(key, [vessel])
    }
  }
  return buckets
}

export function detectCorrelations(vessels: Vessel[], now = Date.now()): CorrelationLink[] {
  const links: CorrelationLink[] = []
  const buckets = bucketByGrid(vessels)

  for (const cluster of buckets.values()) {
    for (let i = 0; i < cluster.length; i += 1) {
      for (let j = i + 1; j < cluster.length; j += 1) {
        const a = cluster[i]
        const b = cluster[j]
        const dKm = haversineKm(a.position, b.position)
        if (dKm > 2) continue

        const bothSlow = a.speed < 3 && b.speed < 3
        const aligned = Math.abs(a.heading - b.heading) < 20
        if (dKm <= RENDEZVOUS_DISTANCE_KM && bothSlow) {
          links.push({ id: `${a.mmsi}-${b.mmsi}-rendezvous`, aMmsi: a.mmsi, bMmsi: b.mmsi, type: "rendezvous", strength: clamp((RENDEZVOUS_DISTANCE_KM - dKm) / RENDEZVOUS_DISTANCE_KM), updatedAt: now })
        } else if (aligned) {
          links.push({ id: `${a.mmsi}-${b.mmsi}-convoy`, aMmsi: a.mmsi, bMmsi: b.mmsi, type: "convoy", strength: clamp((2 - dKm) / 2), updatedAt: now })
        } else {
          links.push({ id: `${a.mmsi}-${b.mmsi}-co`, aMmsi: a.mmsi, bMmsi: b.mmsi, type: "co-location", strength: clamp((2 - dKm) / 2), updatedAt: now })
        }
      }
    }
  }
  return links
}

