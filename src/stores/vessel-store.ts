import { create } from "zustand"
import { Vessel } from "@/types/vessel"

export type VesselWebSocketStatus = "idle" | "connecting" | "connected" | "reconnecting" | "degraded" | "error"

interface VesselState {
  vessels: Map<string, Vessel>
  wsStatus: VesselWebSocketStatus
  lastUpdateTimestamp: number | null
  isDataStale: boolean
  // Actions
  setVessels: (vessels: Vessel[], timestamp?: number) => void
  upsertVessel: (vessel: Vessel) => void
  upsertVessels: (vessels: Vessel[]) => void
  removeVessel: (mmsi: string) => void
  clearVessels: () => void
  setWsStatus: (status: VesselWebSocketStatus) => void
  setDataStale: (stale: boolean) => void
  // Selectors/Computed (we export standard Zustand selectors to get them)
}

export const useVesselStore = create<VesselState>((set) => ({
  vessels: new Map<string, Vessel>(),
  wsStatus: "idle",
  lastUpdateTimestamp: null,
  isDataStale: false,
  setVessels: (vesselsArr, timestamp = Date.now()) =>
    set((state) => {
      const nextVessels = new Map<string, Vessel>()

      for (const vessel of vesselsArr) {
        const existing = state.vessels.get(vessel.mmsi)
        const history = existing
          ? [...existing.history, existing.position].slice(-200)
          : vessel.history.length > 0
            ? vessel.history.slice(-200)
            : [vessel.position]

        nextVessels.set(vessel.mmsi, {
          ...vessel,
          history,
        })
      }

      return {
        vessels: nextVessels,
        lastUpdateTimestamp: timestamp,
        isDataStale: false,
      }
    }),
  upsertVessel: (vessel) =>
    set((state) => {
      const newVessels = new Map(state.vessels)
      
      // Preserve history if updating existing vessel
      const existing = newVessels.get(vessel.mmsi)
      if (existing) {
        // Only keep last 20 positions to prevent memory leaks
        const newHistory = [...existing.history, existing.position].slice(-20)
        vessel.history = newHistory
      }
      
      newVessels.set(vessel.mmsi, vessel)
      return {
        vessels: newVessels,
        lastUpdateTimestamp: Date.now(),
        isDataStale: false,
      }
    }),
  upsertVessels: (vesselsArr) =>
    set((state) => {
      const newVessels = new Map(state.vessels)
      for (const vessel of vesselsArr) {
        const existing = newVessels.get(vessel.mmsi)
        if (existing) {
          const newHistory = [...existing.history, existing.position].slice(-20)
          vessel.history = newHistory
        }
        newVessels.set(vessel.mmsi, vessel)
      }
      return {
        vessels: newVessels,
        lastUpdateTimestamp: Date.now(),
        isDataStale: false,
      }
    }),
  removeVessel: (mmsi) =>
    set((state) => {
      const newVessels = new Map(state.vessels)
      newVessels.delete(mmsi)
      return { vessels: newVessels }
    }),
  clearVessels: () => set({ vessels: new Map(), lastUpdateTimestamp: null }),
  setWsStatus: (status) => set({ wsStatus: status }),
  setDataStale: (stale) => set({ isDataStale: stale }),
}))

// Export a selector to easily array-ify vessels
export const selectVesselArray = (state: VesselState) => Array.from(state.vessels.values())
export const selectDarkVessels = (state: VesselState) => 
  Array.from(state.vessels.values()).filter(v => v.aisStatus === "dark")
export const selectHighThreatVessels = (state: VesselState) => 
  Array.from(state.vessels.values()).filter(v => v.threatScore >= 60)
export const selectVessel = (mmsi: string) => (state: VesselState) => state.vessels.get(mmsi)
