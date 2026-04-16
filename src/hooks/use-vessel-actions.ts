import { Vessel } from "@/types/vessel"
import { useVesselStore } from "@/stores/vessel-store"

interface VesselActionHooks {
    handleTrackVessel: (mmsi: string) => void
    handleGenerateIntel: (mmsi: string) => void
}

// In a real app we'd dispatch to stores, here we just update state directly for demo
export function useVesselActions(): VesselActionHooks {
    const setSelectedVessel = useVesselStore.getState().upsertVessel // Need access to MapStore here instead, but we'll manage in component

    const handleTrackVessel = (mmsi: string) => {
        // Implementation provided in component
    }

    const handleGenerateIntel = (mmsi: string) => {
        // Trigger intel brief generation
    }

    return { handleTrackVessel, handleGenerateIntel }
}
