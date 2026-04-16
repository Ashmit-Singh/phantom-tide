import { create } from "zustand"
import type {
  IncidentReplay,
  ReplayAlert,
  ReplayFrame,
  PlaybackSpeed,
  ReplayAnnotation,
  AnnotationType,
} from "@/types/replay"

interface ReplayState {
  isReplayMode: boolean
  isPlaying: boolean
  incident: IncidentReplay | null
  currentT: number
  currentFrame: ReplayFrame | null
  speed: PlaybackSpeed
  autoPace: boolean
  effectiveSpeed: PlaybackSpeed
  selectedAlertId: string | null
  selectedArtifactId: string | null
  firedEventIndices: Set<number>
  annotations: ReplayAnnotation[]
  isRecording: boolean
  toggleReplayMode: () => void

  enterReplay: (incident: IncidentReplay) => void
  exitReplay: () => void
  setPlaying: (playing: boolean) => void
  togglePlay: () => void
  setCurrentT: (t: number) => void
  seek: (t: number) => void
  setSpeed: (speed: PlaybackSpeed) => void
  setAutoPace: (enabled: boolean) => void
  setEffectiveSpeed: (speed: PlaybackSpeed) => void
  setCurrentFrame: (frame: ReplayFrame | null) => void
  setSelectedAlertId: (alertId: string | null) => void
  setSelectedArtifactId: (artifactId: string | null) => void
  markEventFired: (index: number) => void
  resetFiredEvents: () => void
  addAnnotation: (t: number, text: string, type: AnnotationType) => void
  removeAnnotation: (id: string) => void
  clearAnnotations: () => void
  setRecording: (recording: boolean) => void
}

function getDefaultAlertId(frame: ReplayFrame | null) {
  return frame?.active_alerts[0]?.id ?? null
}

export const useReplayStore = create<ReplayState>((set, get) => ({
  isReplayMode: false,
  isPlaying: false,
  incident: null,
  currentT: 0,
  currentFrame: null,
  speed: 1,
  autoPace: true,
  effectiveSpeed: 1,
  selectedAlertId: null,
  selectedArtifactId: null,
  firedEventIndices: new Set(),
  annotations: [],
  isRecording: false,
  toggleReplayMode: () =>
    set((state) => ({
      isReplayMode: state.incident ? !state.isReplayMode : false,
      isPlaying: false,
    })),

  enterReplay: (incident) =>
    set({
      isReplayMode: true,
      isPlaying: false,
      incident,
      currentT: 0,
      currentFrame: incident.frames[0] ?? null,
      speed: 1,
      autoPace: true,
      effectiveSpeed: 1,
      selectedAlertId: getDefaultAlertId(incident.frames[0] ?? null),
      selectedArtifactId: null,
      firedEventIndices: new Set(),
    }),

  exitReplay: () =>
    set({
      isReplayMode: false,
      isPlaying: false,
      incident: null,
      currentT: 0,
      currentFrame: null,
      selectedAlertId: null,
      selectedArtifactId: null,
      firedEventIndices: new Set(),
      isRecording: false,
    }),

  setPlaying: (playing) => set({ isPlaying: playing }),
  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
  setCurrentT: (t) => set({ currentT: t }),

  seek: (t) => {
    const { incident } = get()
    if (!incident) {
      return
    }

    const frame = findFrame(incident.frames, t)
    const firedEventIndices = new Set<number>()
    incident.metadata.events.forEach((event, index) => {
      if (event.t <= t) {
        firedEventIndices.add(index)
      }
    })

    set((state) => {
      const alerts = frame?.active_alerts || []
      const keepCurrentSelection = alerts.some((alert) => alert.id === state.selectedAlertId)
      return {
        currentT: t,
        currentFrame: frame,
        selectedAlertId: keepCurrentSelection ? state.selectedAlertId : alerts[0]?.id ?? null,
        selectedArtifactId: null,
        firedEventIndices,
      }
    })
  },

  setSpeed: (speed) => set({ speed, effectiveSpeed: speed }),
  setAutoPace: (enabled) =>
    set((state) => ({
      autoPace: enabled,
      effectiveSpeed: enabled ? state.effectiveSpeed : state.speed,
    })),
  setEffectiveSpeed: (speed) => set({ effectiveSpeed: speed }),
  setCurrentFrame: (frame) =>
    set((state) => {
      const alerts = frame?.active_alerts || []
      const keepCurrentSelection = alerts.some((alert) => alert.id === state.selectedAlertId)
      return {
        currentFrame: frame,
        selectedAlertId: keepCurrentSelection ? state.selectedAlertId : alerts[0]?.id ?? null,
      }
    }),
  setSelectedAlertId: (alertId) => set({ selectedAlertId: alertId, selectedArtifactId: null }),
  setSelectedArtifactId: (artifactId) => set({ selectedArtifactId: artifactId }),

  markEventFired: (index) =>
    set((state) => {
      const next = new Set(state.firedEventIndices)
      next.add(index)
      return { firedEventIndices: next }
    }),
  resetFiredEvents: () => set({ firedEventIndices: new Set() }),

  addAnnotation: (t, text, type) =>
    set((state) => {
      const annotation: ReplayAnnotation = {
        id: crypto.randomUUID(),
        t,
        text,
        type,
        createdAt: Date.now(),
      }
      return { annotations: [...state.annotations, annotation] }
    }),

  removeAnnotation: (id) =>
    set((state) => {
      return { annotations: state.annotations.filter((annotation) => annotation.id !== id) }
    }),

  clearAnnotations: () => set({ annotations: [] }),

  setRecording: (recording) => set({ isRecording: recording }),
}))

function findFrame(frames: ReplayFrame[], t: number): ReplayFrame | null {
  if (frames.length === 0) {
    return null
  }

  let lo = 0
  let hi = frames.length - 1
  let result = frames[0]

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (frames[mid].t <= t) {
      result = frames[mid]
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }

  return result
}

export function selectReplayAlertById(
  alerts: ReplayAlert[],
  selectedAlertId: string | null,
): ReplayAlert | null {
  if (alerts.length === 0) {
    return null
  }

  return alerts.find((alert) => alert.id === selectedAlertId) || alerts[0]
}
