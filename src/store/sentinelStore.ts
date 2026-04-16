import { create } from "zustand"
import { devtools, persist } from "zustand/middleware"
import { immer } from "zustand/middleware/immer"
import { enableMapSet } from "immer"
import type { ReplayFrame } from "@/types/replay"
import type { Alert, SentinelStore, ThreatLevel, VesselPosition } from "@/types/sentinel"

enableMapSet()

export const STORE_VERSION = 1

const PERSIST_KEY = "sentinel-store"
const BRIEF_HISTORY_KEY = "sentinel-brief-history"

function vesselToAlert(vessel: VesselPosition): Alert {
  const riskScore = Math.max(0, Math.min(100, Math.round(vessel.anomaly_score * 100)))
  const now = new Date()
  const gapMinutes = Math.max(0, Math.round((Date.now() - new Date(vessel.last_seen).getTime()) / 60_000))

  const threatLevel: ThreatLevel =
    riskScore > 90 ? "CRITICAL" : riskScore > 75 ? "HIGH" : riskScore > 45 ? "MEDIUM" : "LOW"

  return {
    id: `alert-${vessel.mmsi}`,
    mmsi: vessel.mmsi,
    vessel_name: vessel.name,
    risk_score: riskScore,
    threat_level: threatLevel,
    last_position: { lat: vessel.lat, lng: vessel.lng },
    gap_minutes: gapMinutes,
    created_at: now.toISOString(),
    acknowledged: false,
  }
}

function loadBriefHistory() {
  try {
    const raw = sessionStorage.getItem(BRIEF_HISTORY_KEY)
    return raw ? (JSON.parse(raw) as Record<string, unknown[]>) : {}
  } catch {
    return {}
  }
}

function saveBriefHistory(data: Record<string, unknown[]>) {
  try {
    sessionStorage.setItem(BRIEF_HISTORY_KEY, JSON.stringify(data))
  } catch {
    // Ignore storage write issues (private mode/quota).
  }
}

export const useSentinelStore = create<SentinelStore>()(
  devtools(
    persist(
      immer((set) => ({
        vessels: new Map(),
        alerts: [],
        wsStatus: "offline",
        lastUpdate: null,
        selectedMmsi: null,
        isReplayMode: false,
        replaySpeed: 1,
        replayCurrentT: 0,
        replayFrames: [],
        sidebarCollapsed: false,
        briefPanelOpen: false,
        selectedZones: [],
        soundEnabled: true,
        briefHistory: loadBriefHistory(),

        selectVessel: (mmsi) =>
          set((state) => {
            state.selectedMmsi = mmsi
            state.briefPanelOpen = mmsi !== null
          }),

        updateVessels: (positions) =>
          set((state) => {
            positions.forEach((position) => state.vessels.set(position.mmsi, position))
            state.lastUpdate = Date.now()
            state.alerts = [...state.vessels.values()]
              .filter((vessel) => vessel.anomaly_score > 0.65)
              .map(vesselToAlert)
              .sort((a, b) => b.risk_score - a.risk_score)
          }),

        setWsStatus: (status) =>
          set((state) => {
            state.wsStatus = status
          }),

        enterReplayMode: (frames: ReplayFrame[]) =>
          set((state) => {
            state.isReplayMode = true
            state.replayFrames = frames
            state.replayCurrentT = 0
          }),

        exitReplayMode: () =>
          set((state) => {
            state.isReplayMode = false
            state.replayFrames = []
            state.replayCurrentT = 0
          }),

        setReplayT: (t: number) =>
          set((state) => {
            state.replayCurrentT = t
          }),

        setReplaySpeed: (speed: number) =>
          set((state) => {
            state.replaySpeed = speed
          }),

        setSidebarCollapsed: (collapsed: boolean) =>
          set((state) => {
            state.sidebarCollapsed = collapsed
          }),

        setSelectedZones: (zones: string[]) =>
          set((state) => {
            state.selectedZones = zones
          }),

        setSoundEnabled: (enabled: boolean) =>
          set((state) => {
            state.soundEnabled = enabled
          }),

        setBriefHistory: (mmsi: string, entries: unknown[]) =>
          set((state) => {
            state.briefHistory[mmsi] = entries
            saveBriefHistory(state.briefHistory)
          }),
      })),
      {
        name: PERSIST_KEY,
        version: STORE_VERSION,
        partialize: (state) => ({
          sidebarCollapsed: state.sidebarCollapsed,
          selectedZones: state.selectedZones,
          soundEnabled: state.soundEnabled,
          replaySpeed: state.replaySpeed,
        }),
      },
    ),
    { name: "sentinel-global-store" },
  ),
)
