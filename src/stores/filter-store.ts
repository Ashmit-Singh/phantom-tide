import { create } from "zustand"
import { AISStatus, VesselType } from "@/types/vessel"

interface FilterState {
  searchQuery: string
  selectedTypes: Set<VesselType>
  selectedStatuses: Set<AISStatus>
  minThreatScore: number
  
  setSearchQuery: (query: string) => void
  toggleType: (type: VesselType) => void
  toggleStatus: (status: AISStatus) => void
  setMinThreatScore: (score: number) => void
  resetFilters: () => void
}

export const useFilterStore = create<FilterState>((set) => ({
  searchQuery: "",
  selectedTypes: new Set<VesselType>(["cargo", "tanker", "passenger", "fishing", "military", "other"]),
  selectedStatuses: new Set<AISStatus>(["active", "dark", "spoofed", "unknown"]),
  minThreatScore: 0,

  setSearchQuery: (query) => set({ searchQuery: query }),
  toggleType: (type) =>
    set((state) => {
      const newTypes = new Set(state.selectedTypes)
      if (newTypes.has(type)) {
        newTypes.delete(type)
      } else {
        newTypes.add(type)
      }
      return { selectedTypes: newTypes }
    }),
  toggleStatus: (status) =>
    set((state) => {
      const newStatuses = new Set(state.selectedStatuses)
      if (newStatuses.has(status)) {
        newStatuses.delete(status)
      } else {
        newStatuses.add(status)
      }
      return { selectedStatuses: newStatuses }
    }),
  setMinThreatScore: (score) => set({ minThreatScore: score }),
  resetFilters: () =>
    set({
      searchQuery: "",
      selectedTypes: new Set<VesselType>(["cargo", "tanker", "passenger", "fishing", "military", "other"]),
      selectedStatuses: new Set<AISStatus>(["active", "dark", "spoofed", "unknown"]),
      minThreatScore: 0,
    }),
}))
