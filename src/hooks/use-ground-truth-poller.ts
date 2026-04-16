// ─── Ground Truth Poller Hook ──────────────────────────────────────────────
// React hook that manages the ground truth polling lifecycle.
// Starts on mount, stops on unmount, exposes the cache for reconciler lookups.

import { useEffect, useRef } from "react"
import { GroundTruthPoller } from "@/data/ground-truth"
import { useVesselStore, selectVesselArray } from "@/stores/vessel-store"
import type { GroundTruthVessel } from "@/types/dual-engine"
import { isOperationalTenant } from "@/config/runtime"

const RAW_VESSELFINDER_KEY = import.meta.env.VITE_VESSELFINDER_KEY as string | undefined
const VESSELFINDER_KEY =
  RAW_VESSELFINDER_KEY &&
  !RAW_VESSELFINDER_KEY.startsWith("your_") &&
  !RAW_VESSELFINDER_KEY.includes("leave_blank")
    ? RAW_VESSELFINDER_KEY
    : undefined

/** Shared reference so other hooks can read the cache. */
let sharedPollerInstance: GroundTruthPoller | null = null

export function getGroundTruthCache(): Map<string, GroundTruthVessel> {
  return sharedPollerInstance?.getCache() ?? new Map()
}

export function getGroundTruth(mmsi: string): GroundTruthVessel | undefined {
  return sharedPollerInstance?.get(mmsi)
}

export function useGroundTruthPoller(): void {
  const pollerRef = useRef<GroundTruthPoller | null>(null)

  useEffect(() => {
    if (isOperationalTenant && !VESSELFINDER_KEY) {
      return
    }

    const poller = new GroundTruthPoller(VESSELFINDER_KEY || "", 30_000)
    pollerRef.current = poller
    sharedPollerInstance = poller

    poller.start(() => {
      // Return current vessels sorted by threat for the poller to query
      return selectVesselArray(useVesselStore.getState())
    })

    return () => {
      poller.stop()
      pollerRef.current = null
      if (sharedPollerInstance === poller) {
        sharedPollerInstance = null
      }
    }
  }, [])
}
