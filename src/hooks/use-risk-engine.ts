import { useCallback, useRef } from "react"
import { detectCorrelations, detectVesselAnomalies, predictReappearance, scoreVesselRisk } from "@/services/risk-engine"
import { useIntelligenceStore } from "@/stores/intelligence-store"
import type { Vessel } from "@/types/vessel"

function toThreatLevel(score: number): Vessel["threatLevel"] {
  if (score >= 80) return "CRITICAL"
  if (score >= 60) return "HIGH"
  if (score >= 40) return "MEDIUM"
  return "LOW"
}

export function useRiskEngine() {
  const cacheRef = useRef<Map<string, string>>(new Map())
  const setVesselIntel = useIntelligenceStore((s) => s.setVesselIntel)
  const setCorrelations = useIntelligenceStore((s) => s.setCorrelations)

  const processFleet = useCallback(
    (vessels: Vessel[], now = Date.now()) => {
      performance.mark("risk-start")
      const enriched = vessels.map((vessel) => {
        const cacheKey = `${vessel.lastSeen}:${vessel.position[0]}:${vessel.position[1]}:${vessel.speed}:${vessel.heading}:${vessel.aisStatus}:${vessel.anomalyScore}`
        const prev = cacheRef.current.get(vessel.mmsi)
        if (prev === cacheKey) return vessel
        cacheRef.current.set(vessel.mmsi, cacheKey)

        const risk = scoreVesselRisk(vessel, now)
        const anomalies = detectVesselAnomalies(vessel, now)
        const prediction = predictReappearance(vessel, now)
        setVesselIntel(vessel.mmsi, risk, anomalies, prediction, now)
        return {
          ...vessel,
          threatScore: risk.total,
          threatLevel: toThreatLevel(risk.total),
        }
      })
      setCorrelations(detectCorrelations(enriched, now))
      performance.mark("risk-end")
      performance.measure("risk-calc", "risk-start", "risk-end")
      return enriched
    },
    [setCorrelations, setVesselIntel],
  )

  return { processFleet }
}
