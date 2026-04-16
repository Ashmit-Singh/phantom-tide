// ─── Ground Truth Poller (Engine 2) ────────────────────────────────────────
// Polls a secondary API (VesselFinder / MarineTraffic) for ground truth positions.
// Falls back to mock data with realistic drift when no API key is configured.

import type { GroundTruthVessel, GroundTruthProvider } from "@/types/dual-engine"
import type { Vessel } from "@/types/vessel"

const DEFAULT_POLL_INTERVAL = 30_000

// ─── Mock Ground Truth Generator ─────────────────────────────────────────────
// Produces a plausible secondary data source by adding realistic noise to the
// AIS position. This simulates what a satellite / port-state API would report.

function generateMockGroundTruth(vessel: Vessel): GroundTruthVessel {
  // Add realistic positional drift: 0.5–5 km offset
  const driftKm = 0.5 + Math.random() * 4.5
  const driftAngle = Math.random() * 2 * Math.PI
  const dLat = (driftKm / 111) * Math.cos(driftAngle)
  const dLng =
    (driftKm / (111 * Math.cos((vessel.position[1] * Math.PI) / 180))) *
    Math.sin(driftAngle)

  // Add speed jitter ±2 kts
  const speedJitter = (Math.random() - 0.5) * 4
  // Add heading jitter ±10°
  const headingJitter = (Math.random() - 0.5) * 20

  // For dark vessels: add LARGER drift (they may have moved further)
  const darkMultiplier = vessel.aisStatus === "dark" ? 3 : 1

  return {
    mmsi: vessel.mmsi,
    lat: vessel.position[1] + dLat * darkMultiplier,
    lng: vessel.position[0] + dLng * darkMultiplier,
    speed: Math.max(0, vessel.speed + speedJitter),
    heading: ((vessel.heading + headingJitter) % 360 + 360) % 360,
    timestamp: new Date().toISOString(),
    source: "mock" as GroundTruthProvider,
    raw: {
      _note: "Mock ground truth — replace with real API key",
      aisPosition: vessel.position,
      driftKm: driftKm * darkMultiplier,
    },
  }
}

// ─── Real API Fetch ──────────────────────────────────────────────────────────

async function fetchVesselFinderPositions(
  mmsis: string[],
  apiKey: string,
): Promise<GroundTruthVessel[]> {
  // VesselFinder API v2 — batch position lookup
  // In production: GET https://api.vesselfinder.com/vessels?userkey=KEY&mmsi=MMSI1,MMSI2,...
  try {
    const url = `https://api.vesselfinder.com/vessels?userkey=${apiKey}&mmsi=${mmsis.join(",")}`
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) {
      console.warn("[GroundTruth] VesselFinder API error:", res.status)
      return []
    }
    const data = (await res.json()) as Array<Record<string, unknown>>
    return data.map((entry) => ({
      mmsi: String(entry.MMSI || entry.mmsi),
      lat: Number(entry.LAT || entry.lat || 0),
      lng: Number(entry.LON || entry.lon || entry.lng || 0),
      speed: Number(entry.SPEED || entry.speed || 0) / 10, // VF returns speed * 10
      heading: Number(entry.HEADING || entry.heading || 0),
      timestamp: String(entry.TIMESTAMP || new Date().toISOString()),
      source: "vesselfinder" as const,
      raw: entry,
    }))
  } catch (err) {
    console.warn("[GroundTruth] VesselFinder fetch failed:", err)
    return []
  }
}

// ─── Ground Truth Cache ──────────────────────────────────────────────────────

export class GroundTruthPoller {
  private cache = new Map<string, GroundTruthVessel>()
  private intervalId: ReturnType<typeof setInterval> | null = null
  private provider: GroundTruthProvider
  private apiKey: string
  private pollIntervalMs: number
  private hasCompletedInitialPoll = false

  constructor(apiKey?: string, pollIntervalMs = DEFAULT_POLL_INTERVAL) {
    this.apiKey = apiKey || ""
    this.pollIntervalMs = Math.max(pollIntervalMs, DEFAULT_POLL_INTERVAL)
    this.provider = this.apiKey ? "vesselfinder" : "mock"
  }

  /** Start polling. Provide a function that returns the current top-N vessels. */
  start(getTopVessels: () => Vessel[]): void {
    if (this.intervalId) return

    // Immediate first poll
    void this.poll(getTopVessels())

    this.intervalId = setInterval(() => {
      void this.poll(getTopVessels())
    }, this.pollIntervalMs)

    console.log(
      `[GroundTruth] Poller started — provider=${this.provider}, interval=${this.pollIntervalMs}ms`,
    )
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
  }

  getCache(): Map<string, GroundTruthVessel> {
    return this.cache
  }

  get(mmsi: string): GroundTruthVessel | undefined {
    return this.cache.get(mmsi)
  }

  private async poll(vessels: Vessel[]): Promise<void> {
    if (vessels.length === 0) return

    const candidates = this.hasCompletedInitialPoll
      ? [...vessels]
          .sort(
            (a, b) =>
              (b.anomalyScore || b.threatScore) - (a.anomalyScore || a.threatScore),
          )
          .slice(0, 20)
      : [...vessels]

    let results: GroundTruthVessel[]

    if (this.provider === "mock" || !this.apiKey) {
      // Mock: generate realistic ground truth from current AIS positions
      results = candidates.map(generateMockGroundTruth)
    } else {
      results = await fetchVesselFinderPositions(
        candidates.map((v) => v.mmsi),
        this.apiKey,
      )
      // Fallback to mock if API returned nothing
      if (results.length === 0) {
        results = candidates.map(generateMockGroundTruth)
      }
    }

    for (const gt of results) {
      this.cache.set(gt.mmsi, gt)
    }

    this.hasCompletedInitialPoll = true
  }
}
