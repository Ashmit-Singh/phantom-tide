import { Alert, AlertSortMode } from "@/types/alerts"
import { ThreatLevel, Vessel } from "@/types/vessel"

export interface EnrichedAlert extends Alert {
  flag: string
  lastSignalAt: number
  zone: string
  threatLevel: ThreatLevel
}

export const ALERT_LEVELS: Array<ThreatLevel | "ALL"> = ["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"]

const RISK_ZONES = [
  { name: "Caribbean", lon: [-89, -58], lat: [9, 28] },
  { name: "East Med", lon: [15, 38], lat: [28, 38] },
  { name: "Gulf of Guinea", lon: [-5, 12], lat: [-2, 8] },
  { name: "Persian Gulf", lon: [46, 58], lat: [22, 31] },
  { name: "Strait of Malacca", lon: [96, 106], lat: [0, 8] },
] as const

function isWithinRange(value: number, [min, max]: readonly [number, number]) {
  return value >= min && value <= max
}

export function classifyAlertZone(location: [number, number]) {
  const [longitude, latitude] = location

  const zone = RISK_ZONES.find(
    (candidate) => isWithinRange(longitude, candidate.lon) && isWithinRange(latitude, candidate.lat),
  )

  return zone?.name || "Open Ocean"
}

export function getScoreBadgeColor(score: number) {
  if (score >= 70) return "#E24B4A"
  if (score >= 40) return "#EF9F27"
  return "#1D9E75"
}

export function getSeverityAccent(level: ThreatLevel) {
  switch (level) {
    case "CRITICAL":
      return {
        border: "#E24B4A",
        background: "rgba(226,75,74,0.06)",
      }
    case "HIGH":
      return {
        border: "#EF9F27",
        background: "rgba(239,159,39,0.06)",
      }
    case "MEDIUM":
      return {
        border: "#378ADD",
        background: "rgba(55,138,221,0.06)",
      }
    default:
      return {
        border: "#1D9E75",
        background: "rgba(29,158,117,0.06)",
      }
  }
}

export function fuzzyMatch(query: string, value: string) {
  const normalizedQuery = query.trim().toLowerCase()
  const normalizedValue = value.trim().toLowerCase()

  if (!normalizedQuery) {
    return true
  }

  if (normalizedValue.includes(normalizedQuery)) {
    return true
  }

  let queryIndex = 0
  for (const character of normalizedValue) {
    if (character === normalizedQuery[queryIndex]) {
      queryIndex += 1
    }

    if (queryIndex === normalizedQuery.length) {
      return true
    }
  }

  return false
}

export function enrichAlerts(alerts: Alert[], vessels: Map<string, Vessel>) {
  return alerts.map<EnrichedAlert>((alert) => {
    const vessel = vessels.get(alert.vesselMmsi)
    return {
      ...alert,
      flag: vessel?.flag || "UN",
      lastSignalAt: vessel?.lastSeen ?? alert.timestamp,
      zone: classifyAlertZone(alert.location),
      threatLevel: alert.severity,
    }
  })
}

export function sortAlerts(alerts: EnrichedAlert[], sortMode: AlertSortMode) {
  const now = Date.now()
  const byTimeSinceSignal = (alert: EnrichedAlert) => now - alert.lastSignalAt

  return [...alerts].sort((left, right) => {
    if (sortMode === "zone") {
      const zoneComparison = left.zone.localeCompare(right.zone)
      if (zoneComparison !== 0) {
        return zoneComparison
      }
    }

    if (sortMode === "time") {
      const timeDelta = byTimeSinceSignal(right) - byTimeSinceSignal(left)
      if (timeDelta !== 0) {
        return timeDelta
      }
    }

    const scoreDelta = right.threatScoreAtTime - left.threatScoreAtTime
    if (scoreDelta !== 0) {
      return scoreDelta
    }

    return byTimeSinceSignal(right) - byTimeSinceSignal(left)
  })
}
