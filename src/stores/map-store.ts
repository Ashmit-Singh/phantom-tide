import { create } from "zustand"
import { MapLayer, MapViewState, MonitoredZoneConfig } from "@/types/map"

const DEFAULT_MONITORED_ZONE: MonitoredZoneConfig = {
  id: "strait-of-hormuz",
  name: "Strait of Hormuz",
  bounds: [
    [52.0, 24.0],
    [58.8, 27.6],
  ],
}

interface MapStoreState {
  viewState: MapViewState
  activeLayers: Set<MapLayer>
  selectedVesselMmsi: string | null
  monitoredZone: MonitoredZoneConfig
  showRouteTrail: boolean
  
  setViewState: (viewState: Partial<MapViewState>) => void
  toggleLayer: (layer: MapLayer) => void
  selectVessel: (mmsi: string) => void
  clearSelection: () => void
  setSelectedVessel: (mmsi: string | null) => void
  setMonitoredZone: (zone: MonitoredZoneConfig) => void
  toggleRouteTrail: () => void
  setShowRouteTrail: (visible: boolean) => void
}

const DEFAULT_VIEW_STATE: MapViewState = {
  longitude: 0,
  latitude: 20,
  zoom: 2.5,
  pitch: 0,
  bearing: 0,
}

export const useMapStore = create<MapStoreState>((set) => ({
  viewState: DEFAULT_VIEW_STATE,
  activeLayers: new Set<MapLayer>(["vessels", "heatmap", "risk-zones"]),
  selectedVesselMmsi: null,
  monitoredZone: DEFAULT_MONITORED_ZONE,
  showRouteTrail: true,

  setViewState: (update) =>
    set((state) => ({
      viewState: { ...state.viewState, ...update },
    })),
  toggleLayer: (layer) =>
    set((state) => {
      const newLayers = new Set(state.activeLayers)
      if (newLayers.has(layer)) {
        newLayers.delete(layer)
      } else {
        newLayers.add(layer)
      }
      return { activeLayers: newLayers }
    }),
  selectVessel: (mmsi) => set({ selectedVesselMmsi: mmsi }),
  clearSelection: () => set({ selectedVesselMmsi: null }),
  setSelectedVessel: (mmsi) => set({ selectedVesselMmsi: mmsi }),
  setMonitoredZone: (zone) => set({ monitoredZone: zone }),
  toggleRouteTrail: () =>
    set((state) => ({
      showRouteTrail: !state.showRouteTrail,
    })),
  setShowRouteTrail: (visible) => set({ showRouteTrail: visible }),
}))
