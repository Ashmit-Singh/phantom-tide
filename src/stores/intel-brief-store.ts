import { create } from "zustand"
import { IntelBrief } from "@/types/vessel"

interface IntelBriefState {
  briefHistory: Map<string, IntelBrief[]>
  loadingMmsi: string | null
  addBrief: (brief: IntelBrief) => void
  setBriefHistory: (mmsi: string, briefs: IntelBrief[]) => void
  setLoadingMmsi: (mmsi: string | null) => void
  clearBriefHistory: () => void
}

const MAX_BRIEFS_PER_VESSEL = 10

export const useIntelBriefStore = create<IntelBriefState>((set) => ({
  briefHistory: new Map<string, IntelBrief[]>(),
  loadingMmsi: null,
  addBrief: (brief) =>
    set((state) => {
      const nextHistory = new Map(state.briefHistory)
      const existing = nextHistory.get(brief.mmsi) || []
      const nextEntries = [...existing, brief].slice(-MAX_BRIEFS_PER_VESSEL)

      nextHistory.set(brief.mmsi, nextEntries)

      return {
        briefHistory: nextHistory,
        loadingMmsi: state.loadingMmsi === brief.mmsi ? null : state.loadingMmsi,
      }
    }),
  setBriefHistory: (mmsi, briefs) =>
    set((state) => {
      const nextHistory = new Map(state.briefHistory)
      nextHistory.set(mmsi, briefs.slice(-MAX_BRIEFS_PER_VESSEL))
      return { briefHistory: nextHistory }
    }),
  setLoadingMmsi: (mmsi) => set({ loadingMmsi: mmsi }),
  clearBriefHistory: () => set({ briefHistory: new Map(), loadingMmsi: null }),
}))

const EMPTY_BRIEF_ARRAY: IntelBrief[] = []

export const selectBriefHistoryForVessel = (mmsi: string | null) => (state: IntelBriefState) =>
  (mmsi ? state.briefHistory.get(mmsi) : undefined) || EMPTY_BRIEF_ARRAY
