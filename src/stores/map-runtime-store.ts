import type { Map as MapboxMap } from "mapbox-gl"
import { create } from "zustand"

interface MapRuntimeState {
  map: MapboxMap | null
  setMap: (map: MapboxMap | null) => void
}

/** Stores the active Mapbox instance so live data can update sources outside the map component tree. */
export const useMapRuntimeStore = create<MapRuntimeState>((set) => ({
  map: null,
  setMap: (map) => set({ map }),
}))
