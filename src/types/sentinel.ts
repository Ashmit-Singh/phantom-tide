import type { ReplayFrame } from "@/types/replay"

export type ThreatLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
export type VesselStatus = "normal" | "degraded" | "dark"
export type WsStatus = "live" | "reconnecting" | "offline"

export interface VesselPosition {
  mmsi: string
  name: string
  lat: number
  lng: number
  heading: number
  speed_kts: number
  status: VesselStatus
  anomaly_score: number
  last_seen: string
  flag: string
  vessel_type: string
}

export interface Alert {
  id: string
  mmsi: string
  vessel_name: string
  risk_score: number
  threat_level: ThreatLevel
  last_position: { lat: number; lng: number }
  gap_minutes: number
  created_at: string
  acknowledged: boolean
}

export interface SentinelStore {
  vessels: Map<string, VesselPosition>
  alerts: Alert[]
  wsStatus: WsStatus
  lastUpdate: number | null
  selectedMmsi: string | null
  isReplayMode: boolean
  replaySpeed: number
  replayCurrentT: number
  replayFrames: ReplayFrame[]
  sidebarCollapsed: boolean
  briefPanelOpen: boolean
  selectedZones: string[]
  soundEnabled: boolean
  briefHistory: Record<string, unknown[]>
  selectVessel: (mmsi: string | null) => void
  updateVessels: (positions: VesselPosition[]) => void
  setWsStatus: (status: WsStatus) => void
  enterReplayMode: (frames: ReplayFrame[]) => void
  exitReplayMode: () => void
  setReplayT: (t: number) => void
  setReplaySpeed: (speed: number) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setSelectedZones: (zones: string[]) => void
  setSoundEnabled: (enabled: boolean) => void
  setBriefHistory: (mmsi: string, entries: unknown[]) => void
}
