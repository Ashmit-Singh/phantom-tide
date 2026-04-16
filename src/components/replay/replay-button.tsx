import { useCallback, useState } from "react"
import { RotateCcw } from "lucide-react"
import { useReplayStore } from "@/stores/replay-store"
import type { IncidentReplay } from "@/types/replay"

const REPLAY_INCIDENT = import.meta.env.VITE_REPLAY_INCIDENT || "dark_tanker_2023"

/**
 * Replay toggle button for the navbar.
 * Loads incident data and enters/exits replay mode.
 */
export function ReplayButton() {
  const isReplayMode = useReplayStore((s) => s.isReplayMode)
  const enterReplay = useReplayStore((s) => s.enterReplay)
  const exitReplay = useReplayStore((s) => s.exitReplay)
  const [loading, setLoading] = useState(false)

  const handleClick = useCallback(async () => {
    if (isReplayMode) {
      exitReplay()
      return
    }

    setLoading(true)
    try {
      const response = await fetch(`/incidents/${REPLAY_INCIDENT}.json`)
      const data: IncidentReplay = await response.json()
      enterReplay(data)
    } catch (err) {
      console.error("Failed to load incident data:", err)
    } finally {
      setLoading(false)
    }
  }, [isReplayMode, enterReplay, exitReplay])

  if (isReplayMode) {
    return (
      <button
        onClick={handleClick}
        className="flex items-center gap-1.5 rounded border border-sky-400/40 bg-sky-400/15 px-2.5 py-1 transition-colors hover:bg-sky-400/25"
        title="Exit Replay Mode"
      >
        <RotateCcw size={11} className="text-sky-300" />
        <span className="font-mono text-[10px] font-medium tracking-wider text-sky-300">
          EXIT REPLAY
        </span>
      </button>
    )
  }

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className="flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2.5 py-1 hover:bg-white/10 transition-colors disabled:opacity-50"
      title="Enter Time-Travel Replay"
    >
      <RotateCcw size={11} className={`text-white/40 ${loading ? "animate-spin" : ""}`} />
      <span className="font-mono text-[10px] text-white/40 tracking-wider">
        {loading ? "LOADING…" : "TIME-TRAVEL"}
      </span>
    </button>
  )
}
