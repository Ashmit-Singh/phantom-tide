import { useEffect } from "react"
import { isOperationalTenant } from "@/config/runtime"
import { useVesselStore } from "@/stores/vessel-store"

export function useAISStreamLive(): void {
  const setWsStatus = useVesselStore((state) => state.setWsStatus)
  const setDataStale = useVesselStore((state) => state.setDataStale)

  useEffect(() => {
    if (isOperationalTenant) {
      setWsStatus("degraded")
      setDataStale(true)
    }
  }, [setDataStale, setWsStatus])
}
