import { useQuery } from "@tanstack/react-query"
import { z } from "zod"
import { normaliseRoutePayload } from "@/lib/map-geojson"
import type { VesselRouteWaypoint } from "@/types/vessel"

const routeWaypointSchema = z.object({
  timestamp: z.number().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  speed: z.number().optional(),
  heading: z.number().optional(),
}).passthrough()

const routeSchema = z.array(routeWaypointSchema)

async function fetchVesselRoute(mmsi: string): Promise<VesselRouteWaypoint[]> {
  const response = await fetch(`/api/vessel/${mmsi}/route`)

  if (!response.ok) {
    return []
  }

  const payload = routeSchema.parse(await response.json())
  return normaliseRoutePayload(payload as any)
}

/** Fetches recent route history for the selected vessel when the trail overlay is enabled. */
export function useVesselRouteQuery(mmsi: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["vessel-route", mmsi],
    queryFn: () => fetchVesselRoute(mmsi || ""),
    enabled: enabled && !!mmsi,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: 1,
  })
}
