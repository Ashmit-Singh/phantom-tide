import { useRef, useState, type MouseEvent } from "react"
import {
  Circle,
  Download,
  Gauge,
  MessageSquarePlus,
  Pause,
  Play,
  Square,
  X,
} from "lucide-react"
import { useReplayStore } from "@/stores/replay-store"
import type { AnnotationType, IncidentEventType, PlaybackSpeed } from "@/types/replay"

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 1, 2, 4, 8]

const EVENT_COLORS: Record<IncidentEventType, string> = {
  nominal: "#1d9e75",
  ais_gap: "#ef9f27",
  sar_contact: "#378add",
  ship_to_ship: "#e24b4a",
  evidence_ingested: "#8b5cf6",
  analyst_note: "#94a3b8",
}

const ANNOTATION_COLORS: Record<AnnotationType, string> = {
  observation: "#3b82f6",
  hypothesis: "#a855f7",
  question: "#14b8a6",
}

function formatReplayTimestamp(startTime: string, minutes: number) {
  const date = new Date(startTime)
  if (Number.isNaN(date.getTime())) {
    return `${Math.round(minutes)}m`
  }

  date.setUTCMinutes(date.getUTCMinutes() + Math.round(minutes))
  return date.toISOString().slice(11, 16)
}

function EventMarker({
  position,
  label,
  type,
}: {
  position: number
  label: string
  type: IncidentEventType
}) {
  const [hover, setHover] = useState(false)

  return (
    <div
      className="absolute top-0 -translate-x-px"
      style={{ left: `${position}%` }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div
        className="mt-[5px] h-4 w-[2px] rounded-full"
        style={{ background: EVENT_COLORS[type], boxShadow: `0 0 6px ${EVENT_COLORS[type]}55` }}
      />
      {hover ? (
        <div className="absolute bottom-full left-1/2 z-50 mb-2 min-w-[180px] -translate-x-1/2 rounded border border-white/10 bg-[#0e1320] px-3 py-2 shadow-xl">
          <div className="mb-1 font-mono text-[9px] uppercase tracking-wider" style={{ color: EVENT_COLORS[type] }}>
            {type.replaceAll("_", " ")}
          </div>
          <p className="font-mono text-[10px] leading-relaxed text-white/70">{label}</p>
        </div>
      ) : null}
    </div>
  )
}

function AnnotationMarker({
  position,
  type,
  text,
  onRemove,
}: {
  position: number
  type: AnnotationType
  text: string
  onRemove: () => void
}) {
  const [hover, setHover] = useState(false)

  return (
    <div
      className="absolute top-0 -translate-x-1"
      style={{ left: `${position}%` }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div
        className="mt-[7px] h-2 w-2 rotate-45"
        style={{ background: ANNOTATION_COLORS[type], boxShadow: `0 0 6px ${ANNOTATION_COLORS[type]}66` }}
      />
      {hover ? (
        <div className="absolute bottom-full left-1/2 z-50 mb-3 min-w-[160px] -translate-x-1/2 rounded border border-white/10 bg-[#0e1320] px-3 py-2 shadow-xl">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-mono text-[9px] uppercase tracking-wider" style={{ color: ANNOTATION_COLORS[type] }}>
              {type}
            </span>
            <button onClick={onRemove} className="text-white/25 transition-colors hover:text-white/50">
              <X size={8} />
            </button>
          </div>
          <p className="font-mono text-[10px] text-white/65">{text}</p>
        </div>
      ) : null}
    </div>
  )
}

export function ReplayScrubber() {
  const incident = useReplayStore((state) => state.incident)
  const isPlaying = useReplayStore((state) => state.isPlaying)
  const currentT = useReplayStore((state) => state.currentT)
  const speed = useReplayStore((state) => state.speed)
  const effectiveSpeed = useReplayStore((state) => state.effectiveSpeed)
  const autoPace = useReplayStore((state) => state.autoPace)
  const isRecording = useReplayStore((state) => state.isRecording)
  const annotations = useReplayStore((state) => state.annotations)

  const togglePlay = useReplayStore((state) => state.togglePlay)
  const seek = useReplayStore((state) => state.seek)
  const setSpeed = useReplayStore((state) => state.setSpeed)
  const setAutoPace = useReplayStore((state) => state.setAutoPace)
  const exitReplay = useReplayStore((state) => state.exitReplay)
  const setRecording = useReplayStore((state) => state.setRecording)
  const addAnnotation = useReplayStore((state) => state.addAnnotation)
  const removeAnnotation = useReplayStore((state) => state.removeAnnotation)

  const trackRef = useRef<HTMLDivElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const [showAnnotationInput, setShowAnnotationInput] = useState(false)
  const [annotationT, setAnnotationT] = useState(0)
  const [annotationText, setAnnotationText] = useState("")
  const [annotationType, setAnnotationType] = useState<AnnotationType>("observation")
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false)

  if (!incident) {
    return null
  }

  const duration = incident.metadata.duration_minutes
  const progress = duration > 0 ? (currentT / duration) * 100 : 0

  const handleTrackPointer = (clientX: number) => {
    if (!trackRef.current) {
      return 0
    }
    const rect = trackRef.current.getBoundingClientRect()
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  }

  const handleTrackClick = (event: MouseEvent) => {
    seek(handleTrackPointer(event.clientX) * duration)
  }

  const handleTrackDoubleClick = (event: MouseEvent) => {
    const nextT = handleTrackPointer(event.clientX) * duration
    setAnnotationT(nextT)
    setAnnotationText("")
    setShowAnnotationInput(true)
  }

  const submitAnnotation = () => {
    if (annotationText.trim()) {
      addAnnotation(annotationT, annotationText.trim(), annotationType)
    }
    setShowAnnotationInput(false)
  }

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9" })
      chunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "video/webm" })
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement("a")
        anchor.href = url
        anchor.download = `sentinel_replay_${incident.metadata.incident_id}.webm`
        anchor.click()
        URL.revokeObjectURL(url)
        stream.getTracks().forEach((track) => track.stop())
      }
      recorder.start()
      mediaRecorderRef.current = recorder
      setRecording(true)
    } catch {
      // User cancelled recording.
    }
  }

  const handleStopRecording = () => {
    mediaRecorderRef.current?.stop()
    mediaRecorderRef.current = null
    setRecording(false)
  }

  return (
    <div
      className="sentinel-replay-scrubber fixed bottom-0 left-0 right-0 z-50 flex items-center gap-3 border-t border-white/[0.08] px-4"
      style={{ height: 64, background: "linear-gradient(180deg, #0a0f1a 0%, #060910 100%)" }}
    >
      <div className="flex shrink-0 items-center gap-2">
        <button
          onClick={togglePlay}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/15"
          title={isPlaying ? "Pause replay" : "Play replay"}
        >
          {isPlaying ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
        </button>

        <button
          onClick={exitReplay}
          className="flex h-7 w-7 items-center justify-center rounded bg-white/5 text-white/50 transition-colors hover:bg-red-500/20 hover:text-red-400"
          title="Exit replay"
        >
          <Square size={12} />
        </button>

        <div className="relative">
          <button
            onClick={() => setSpeedMenuOpen((open) => !open)}
            className="flex items-center gap-1 rounded border border-white/10 bg-white/5 px-2 py-1 transition-colors hover:bg-white/10"
          >
            <Gauge size={10} className="text-white/40" />
            <span className="font-mono text-[10px] text-white/60">
              {autoPace && effectiveSpeed !== speed ? `${effectiveSpeed}×` : `${speed}×`}
            </span>
          </button>

          {speedMenuOpen ? (
            <div className="absolute bottom-full left-0 z-50 mb-1 overflow-hidden rounded border border-white/10 bg-[#0e1320] shadow-xl">
              {SPEED_OPTIONS.map((value) => (
                <button
                  key={value}
                  onClick={() => {
                    setSpeed(value)
                    setSpeedMenuOpen(false)
                  }}
                  className={`block w-full px-3 py-1.5 text-left font-mono text-[10px] transition-colors ${
                    speed === value ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5 hover:text-white/70"
                  }`}
                >
                  {value}×
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <button
          onClick={() => setAutoPace(!autoPace)}
          className={`rounded border px-2 py-1 font-mono text-[9px] tracking-wider transition-colors ${
            autoPace
              ? "border-sky-400/30 bg-sky-400/12 text-sky-300"
              : "border-white/10 bg-white/5 text-white/35 hover:text-white/55"
          }`}
          title="Adaptive pacing near evidence events"
        >
          AUTO
        </button>
      </div>

      <div className="relative mx-2 flex-1">
        <div ref={trackRef} className="relative h-6 cursor-pointer" onClick={handleTrackClick} onDoubleClick={handleTrackDoubleClick}>
          <div className="absolute left-0 right-0 top-[10px] h-[4px] rounded-full bg-white/10">
            <div
              className="absolute left-0 top-0 h-full rounded-full"
              style={{
                width: `${progress}%`,
                background: "linear-gradient(90deg, #38bdf8, #60a5fa)",
                boxShadow: "0 0 8px rgba(56,189,248,0.4)",
              }}
            />
          </div>

          <div
            className="absolute top-[6px] z-10 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-[#060910] bg-sky-300 shadow-lg"
            style={{ left: `${progress}%` }}
          />

          {incident.metadata.events.map((event) => (
            <EventMarker
              key={`${event.type}-${event.t}-${event.label}`}
              position={duration > 0 ? (event.t / duration) * 100 : 0}
              label={`${formatReplayTimestamp(incident.metadata.start_time, event.t)}Z · ${event.label}`}
              type={event.type}
            />
          ))}

          {annotations.map((annotation) => (
            <AnnotationMarker
              key={annotation.id}
              position={duration > 0 ? (annotation.t / duration) * 100 : 0}
              type={annotation.type}
              text={annotation.text}
              onRemove={() => removeAnnotation(annotation.id)}
            />
          ))}
        </div>

        <div className="mt-1 flex items-center justify-between px-0.5 font-mono text-[9px] text-white/35">
          <span>{formatReplayTimestamp(incident.metadata.start_time, 0)}Z</span>
          <span>{formatReplayTimestamp(incident.metadata.start_time, duration / 2)}Z</span>
          <span>{formatReplayTimestamp(incident.metadata.start_time, duration)}Z</span>
        </div>

        {showAnnotationInput ? (
          <div
            className="absolute bottom-full z-50 mb-3 min-w-[240px] rounded-lg border border-white/10 bg-[#0e1320] p-3 shadow-xl"
            style={{ left: `${duration > 0 ? (annotationT / duration) * 100 : 0}%`, transform: "translateX(-50%)" }}
          >
            <div className="mb-2 flex items-center gap-2">
              <MessageSquarePlus size={12} className="text-white/40" />
              <span className="font-mono text-[9px] tracking-wider text-white/40">
                ADD NOTE AT {formatReplayTimestamp(incident.metadata.start_time, annotationT)}Z
              </span>
            </div>
            <input
              autoFocus
              value={annotationText}
              onChange={(event) => setAnnotationText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submitAnnotation()
                if (event.key === "Escape") setShowAnnotationInput(false)
              }}
              placeholder="Type your note…"
              className="w-full rounded border border-white/10 bg-white/5 px-2 py-1.5 font-mono text-[11px] text-white/80 placeholder:text-white/20 focus:border-sky-400/50 focus:outline-none"
            />
            <div className="mt-2 flex items-center gap-2">
              {(["observation", "hypothesis", "question"] as AnnotationType[]).map((value) => (
                <button
                  key={value}
                  onClick={() => setAnnotationType(value)}
                  className={`rounded border px-2 py-0.5 font-mono text-[8px] uppercase tracking-wider transition-colors ${
                    annotationType === value ? "text-white" : "text-white/35 hover:text-white/55"
                  }`}
                  style={{
                    background: annotationType === value ? `${ANNOTATION_COLORS[value]}26` : "transparent",
                    borderColor: annotationType === value ? `${ANNOTATION_COLORS[value]}50` : "transparent",
                  }}
                >
                  {value}
                </button>
              ))}
              <button
                onClick={submitAnnotation}
                className="ml-auto rounded bg-sky-400/20 px-2 py-0.5 font-mono text-[8px] text-sky-300 transition-colors hover:bg-sky-400/30"
              >
                ADD
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="font-mono text-[11px] tabular-nums">
          <span className="text-white/75">{formatReplayTimestamp(incident.metadata.start_time, currentT)}Z</span>
          <span className="mx-1 text-white/20">/</span>
          <span className="text-white/35">{formatReplayTimestamp(incident.metadata.start_time, duration)}Z</span>
        </div>

        {isRecording ? (
          <button
            onClick={handleStopRecording}
            className="flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/15 px-2.5 py-1 transition-colors hover:bg-red-500/25"
          >
            <Circle size={8} className="animate-pulse fill-red-500 text-red-400" />
            <span className="font-mono text-[9px] tracking-wider text-red-400">STOP</span>
          </button>
        ) : (
          <button
            onClick={handleStartRecording}
            className="flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2.5 py-1 transition-colors hover:bg-white/10"
            title="Record screen capture"
          >
            <Circle size={8} className="text-white/40" />
            <span className="font-mono text-[9px] tracking-wider text-white/40">REC</span>
          </button>
        )}

        {annotations.length > 0 ? (
          <button
            onClick={() => {
              const data = JSON.stringify({ incident_id: incident.metadata.incident_id, annotations }, null, 2)
              const blob = new Blob([data], { type: "application/json" })
              const url = URL.createObjectURL(blob)
              const anchor = document.createElement("a")
              anchor.href = url
              anchor.download = `sentinel_annotations_${incident.metadata.incident_id}.json`
              anchor.click()
              URL.revokeObjectURL(url)
            }}
            className="flex items-center gap-1 rounded border border-white/10 bg-white/5 px-2 py-1 transition-colors hover:bg-white/10"
            title="Export annotations"
          >
            <Download size={10} className="text-white/40" />
            <span className="font-mono text-[9px] text-white/35">{annotations.length}</span>
          </button>
        ) : null}
      </div>
    </div>
  )
}
