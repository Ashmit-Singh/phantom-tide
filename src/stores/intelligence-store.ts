import { create } from "zustand"
import type { CorrelationLink, DetectedAnomaly, ReappearancePrediction, RiskScore, RiskTimelinePoint } from "@/types/intelligence"

interface IntelligenceState {
  riskByMmsi: Record<string, RiskScore>
  anomaliesByMmsi: Record<string, DetectedAnomaly[]>
  predictionsByMmsi: Record<string, ReappearancePrediction>
  correlations: CorrelationLink[]
  timelineByMmsi: Record<string, RiskTimelinePoint[]>
  setVesselIntel: (mmsi: string, risk: RiskScore, anomalies: DetectedAnomaly[], prediction: ReappearancePrediction | null, timestamp: number) => void
  setCorrelations: (links: CorrelationLink[]) => void
}

const MAX_TIMELINE_POINTS = 120

export const useIntelligenceStore = create<IntelligenceState>((set) => ({
  riskByMmsi: {},
  anomaliesByMmsi: {},
  predictionsByMmsi: {},
  correlations: [],
  timelineByMmsi: {},
  setVesselIntel: (mmsi, risk, anomalies, prediction, timestamp) =>
    set((state) => {
      const prevTimeline = state.timelineByMmsi[mmsi] || []
      const events = anomalies.map((a) => (a.type === "gap" ? "ais_loss" : a.type === "rendezvous" ? "sanctions_hit" : "reappearance")) as Array<"ais_loss" | "sanctions_hit" | "reappearance">
      const nextPoint: RiskTimelinePoint = { t: timestamp, score: risk.total, events }

      return {
        riskByMmsi: { ...state.riskByMmsi, [mmsi]: risk },
        anomaliesByMmsi: { ...state.anomaliesByMmsi, [mmsi]: anomalies },
        predictionsByMmsi: prediction ? { ...state.predictionsByMmsi, [mmsi]: prediction } : state.predictionsByMmsi,
        timelineByMmsi: {
          ...state.timelineByMmsi,
          [mmsi]: [...prevTimeline, nextPoint].slice(-MAX_TIMELINE_POINTS),
        },
      }
    }),
  setCorrelations: (links) => set({ correlations: links }),
}))
