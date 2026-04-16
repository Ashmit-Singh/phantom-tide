import { AlertTriangle, History } from "lucide-react"
import { useReplayStore } from "@/stores/replay-store"

function formatReplayClock(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return date.toISOString().slice(11, 16)
}

export function ReplayBanner() {
  const isReplayMode = useReplayStore((state) => state.isReplayMode)
  const incident = useReplayStore((state) => state.incident)
  const currentFrame = useReplayStore((state) => state.currentFrame)

  if (!isReplayMode || !incident || !currentFrame) {
    return null
  }

  return (
    <div
      className="sentinel-replay-banner fixed left-0 right-0 top-[84px] z-40 flex items-center justify-center gap-3 border-b py-1.5"
      style={{
        background: "linear-gradient(90deg, rgba(56,189,248,0.08) 0%, rgba(56,189,248,0.15) 50%, rgba(56,189,248,0.08) 100%)",
        borderBottomColor: "rgba(56,189,248,0.2)",
      }}
    >
      <div className="flex items-center gap-1.5">
        <History size={12} className="text-sky-300" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.25em] text-sky-300">
          REPLAY MODE — data presented as of {currentFrame.ingested_cutoff}
        </span>
      </div>

      <span className="font-mono text-[10px] text-sky-300/70">{incident.metadata.incident_id}</span>
      <span className="font-mono text-[10px] font-medium text-sky-200">{incident.metadata.title}</span>

      <div className="h-3 w-px bg-sky-300/20" />

      <span className="font-mono text-[10px] text-sky-300/80">
        World state as of {formatReplayClock(currentFrame.timestamp)}Z
      </span>

      <div className="h-3 w-px bg-sky-300/20" />

      <div className="flex items-center gap-1.5">
        <AlertTriangle size={11} className="text-sky-200/80" />
        <span className="font-mono text-[9px] text-sky-100/60">
          Query cutoff uses <span className="text-sky-100/85">ingested_at &lt;= {currentFrame.ingested_cutoff}</span>
        </span>
      </div>
    </div>
  )
}
