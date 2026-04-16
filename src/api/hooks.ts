import { useQuery } from "@tanstack/react-query"
import { fetchIntelBrief } from "@/api/fetchIntelBrief"
import type { Alert } from "@/types/alerts"
import type { Vessel } from "@/types/vessel"

export function useIntelBrief(
  vessel: Vessel | null,
  alert: Alert | null,
  enabledByRisk = true,
) {
  return useQuery({
    queryKey: [
      "intel-brief",
      vessel?.mmsi || null,
      alert?.id || null,
      vessel?.lastSeen || null,
      vessel?.threatLevel || null,
      vessel ? Math.round(vessel.anomalyScore) : null,
    ],
    queryFn: () => fetchIntelBrief(vessel!, alert),
    enabled: vessel !== null && enabledByRisk,
    staleTime: 5 * 60 * 1000,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
  })
}
