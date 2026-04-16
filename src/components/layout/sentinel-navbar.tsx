import { useState, useEffect, useRef, useCallback } from "react"
import { BarChart3, Bell, WifiOff, RefreshCw, Volume2, VolumeX } from "lucide-react"
import { useVesselStore } from "@/stores/vessel-store"
import { useAlertStore } from "@/stores/alert-store"
import { useUiStore } from "@/stores/ui-store"
import { NotificationCenter } from "./notification-center"
import { ReplayButton } from "@/components/replay/replay-button"
import { sentinelAudio } from "@/audio/sentinel-audio"
import { useReplayStore } from "@/stores/replay-store"

/* ─── Sentinel Logo SVG ─── */
function SentinelLogo() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="sentinel-logo-icon"
    >
      {/* Outer radar ring */}
      <circle cx="16" cy="16" r="14" stroke="rgba(59,130,246,0.5)" strokeWidth="1" fill="none" />
      <circle cx="16" cy="16" r="10" stroke="rgba(59,130,246,0.3)" strokeWidth="0.75" fill="none" />
      <circle cx="16" cy="16" r="6" stroke="rgba(59,130,246,0.2)" strokeWidth="0.5" fill="none" />
      {/* Radar sweep line */}
      <line
        x1="16" y1="16" x2="16" y2="2"
        stroke="url(#radarGrad)"
        strokeWidth="1.5"
        strokeLinecap="round"
        className="animate-radar-sweep origin-center"
      />
      {/* Center dot */}
      <circle cx="16" cy="16" r="2" fill="#3b82f6" />
      <circle cx="16" cy="16" r="1" fill="#60a5fa" />
      {/* Anchor cross-hairs */}
      <line x1="16" y1="8" x2="16" y2="4" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />
      <line x1="16" y1="24" x2="16" y2="28" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />
      <line x1="8" y1="16" x2="4" y2="16" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />
      <line x1="24" y1="16" x2="28" y2="16" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />
      {/* Blip */}
      <circle cx="22" cy="10" r="1.5" fill="#ef4444" className="animate-pulse" opacity="0.8" />
      <defs>
        <linearGradient id="radarGrad" x1="16" y1="16" x2="16" y2="2">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}

/* ─── Pulse Dot ─── */
function PulseDot({ color }: { color: "red" | "green" | "amber" }) {
  const colorMap = {
    red: "bg-red-500",
    green: "bg-emerald-500",
    amber: "bg-amber-500",
  }
  return (
    <span className="relative flex h-2 w-2">
      <span
        className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${colorMap[color]}`}
      />
      <span
        className={`relative inline-flex h-2 w-2 rounded-full ${colorMap[color]}`}
      />
    </span>
  )
}

/* ─── Flip Number Display ─── */
function FlipNumber({ value }: { value: number }) {
  const [displayValue, setDisplayValue] = useState(value)
  const [flipping, setFlipping] = useState(false)
  const prevValue = useRef(value)

  useEffect(() => {
    if (prevValue.current !== value) {
      setFlipping(true)
      const timer = setTimeout(() => {
        setDisplayValue(value)
        setFlipping(false)
        prevValue.current = value
      }, 300)
      return () => clearTimeout(timer)
    }
  }, [value])

  return (
    <span
      className={`sentinel-flip-number inline-block font-mono text-xs text-white/80 ${flipping ? "sentinel-flip-out" : "sentinel-flip-in"}`}
    >
      {displayValue}
    </span>
  )
}

/* ─── WS Status Chip ─── */
function WsStatusChip() {
  const wsStatus = useVesselStore((s) => s.wsStatus)

  if (wsStatus === "connected") {
    return (
      <div className="flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5">
        <PulseDot color="green" />
        <span className="font-mono text-[10px] text-emerald-400 tracking-wide">LIVE</span>
      </div>
    )
  }

  if (wsStatus === "reconnecting" || wsStatus === "connecting") {
    return (
      <div className="flex items-center gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 animate-pulse">
        <RefreshCw size={10} className="text-amber-400 animate-spin" />
        <span className="font-mono text-[10px] text-amber-400 tracking-wide">RECONNECTING</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-1.5 rounded border border-red-500/30 bg-red-500/10 px-2 py-0.5">
      <WifiOff size={10} className="text-red-400" />
      <span className="font-mono text-[10px] text-red-400 tracking-wide">OFFLINE</span>
      <button
        onClick={() => window.location.reload()}
        className="ml-1 font-mono text-[9px] text-red-300 underline underline-offset-2 hover:text-red-200 transition-colors"
      >
        RETRY
      </button>
    </div>
  )
}

/* ─── UTC Clock ─── */
function UtcClock() {
  const [time, setTime] = useState(() => formatUtcTime())

  useEffect(() => {
    let frameId: number
    const tick = () => {
      setTime(formatUtcTime())
      frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [])

  return (
    <span className="font-mono text-[11px] text-white/50 tabular-nums tracking-wider">
      {time}
      <span className="ml-1 text-[9px] text-white/25">UTC</span>
    </span>
  )
}

function formatUtcTime(): string {
  const now = new Date()
  return now.toISOString().slice(11, 19)
}

/* ─── Last Update ─── */
function LastUpdate() {
  const lastUpdateTimestamp = useVesselStore((s) => s.lastUpdateTimestamp)
  const [secondsAgo, setSecondsAgo] = useState(0)

  useEffect(() => {
    if (!lastUpdateTimestamp) return
    let frameId: number
    const tick = () => {
      setSecondsAgo(Math.floor((Date.now() - lastUpdateTimestamp) / 1000))
      frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [lastUpdateTimestamp])

  if (!lastUpdateTimestamp) {
    return (
      <span className="font-mono text-[10px] text-white/30">NO DATA</span>
    )
  }

  const colorClass =
    secondsAgo > 120
      ? "text-red-400"
      : secondsAgo > 60
        ? "text-amber-400"
        : "text-white/40"

  return (
    <span className={`font-mono text-[10px] transition-colors duration-500 ${colorClass}`}>
      Updated {secondsAgo}s ago
    </span>
  )
}

/* ═══════════════════════════════════════════
   SENTINEL NAVBAR — Main Export
   ═══════════════════════════════════════════ */
export function SentinelNavbar() {
  const liveAlerts = useAlertStore((s) => s.alerts)
  const isReplayMode = useReplayStore((s) => s.isReplayMode)
  const replayFrame = useReplayStore((s) => s.currentFrame)
  const alertSoundEnabled = useUiStore((s) => s.alertSoundEnabled)
  const toggleAlertSound = useUiStore((s) => s.toggleAlertSound)
  const analyticsOpen = useUiStore((s) => s.analyticsOpen)
  const toggleAnalyticsOpen = useUiStore((s) => s.toggleAnalyticsOpen)
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen)
  const notificationPanelOpen = useUiStore((s) => s.notificationPanelOpen)
  const toggleNotificationPanel = useUiStore((s) => s.toggleNotificationPanel)
  const notifications = useUiStore((s) => s.notifications)
  const markAllNotificationsRead = useUiStore((s) => s.markAllNotificationsRead)
  const bellRef = useRef<HTMLButtonElement>(null)

  const alerts = isReplayMode ? replayFrame?.active_alerts || [] : liveAlerts
  const activeCount = alerts.filter((a) => !a.read).length
  const unreadNotifCount = notifications.filter((n) => !n.read).length

  const handleBellClick = useCallback(() => {
    if (!notificationPanelOpen) {
      // Mark all as read when opening
      markAllNotificationsRead()
    }
    toggleNotificationPanel()
  }, [notificationPanelOpen, toggleNotificationPanel, markAllNotificationsRead])

  const handleAudioToggle = useCallback(() => {
    toggleAlertSound()
    void sentinelAudio.ensureResumed()
  }, [toggleAlertSound])

  return (
    <header
      id="sentinel-navbar"
      className="sentinel-navbar fixed top-0 left-0 right-0 z-50 flex h-12 items-center justify-between border-b border-white/[0.06] px-4"
      style={{ background: "linear-gradient(180deg, #0a0f1a 0%, #080d17 100%)" }}
    >
      {/* ─── Left Block ─── */}
      <div className="flex items-center gap-3">
        <SentinelLogo />
        <div className="hidden sm:block">
          <p className="text-xs font-mono text-white/90 tracking-[0.2em] leading-none">
            SENTINEL
          </p>
          <p className="text-[10px] font-mono text-white/40 tracking-[0.15em] leading-none mt-0.5">
            MARITIME INTELLIGENCE
          </p>
        </div>
      </div>

      {/* ─── Center Block — Incident Counter ─── */}
      <div className="flex items-center gap-2 rounded border border-white/10 bg-white/5 px-4 py-1.5">
        <PulseDot color={activeCount > 0 ? "red" : "green"} />
        <span className="font-mono text-xs text-white/80 tracking-wide">
          <FlipNumber value={activeCount} /> ACTIVE INCIDENT{activeCount !== 1 ? "S" : ""}
        </span>
      </div>

      {/* ─── Right Block ─── */}
      <div className="flex items-center gap-3">
        {/* UTC Clock */}
        <UtcClock />

        {/* Separator */}
        <div className="hidden md:block h-4 w-px bg-white/10" />

        {/* WS Status */}
        <div className="hidden md:flex">
          <WsStatusChip />
        </div>

        {/* Separator */}
        <div className="hidden md:block h-4 w-px bg-white/10" />

        {/* Replay Button */}
        <div className="hidden md:flex">
          <ReplayButton />
        </div>

        {/* Separator */}
        <div className="hidden md:block h-4 w-px bg-white/10" />

        {/* Last update */}
        <div className="hidden lg:flex">
          <LastUpdate />
        </div>

        {/* Separator */}
        <div className="hidden lg:block h-4 w-px bg-white/10" />

        {/* Analytics */}
        <button
          onClick={toggleAnalyticsOpen}
          className={`hidden sm:flex items-center gap-1.5 rounded border px-2 py-1 transition-colors ${
            analyticsOpen
              ? "border-blue-500/35 bg-blue-500/12 text-blue-300"
              : "border-white/10 bg-white/5 text-white/40 hover:bg-white/10 hover:text-white/75"
          }`}
          title="Toggle analytics"
        >
          <BarChart3 size={12} />
          <span className="font-mono text-[10px] tracking-wider">ANALYTICS</span>
        </button>

        {/* Cmd+K search trigger */}
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden sm:flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2 py-1 hover:bg-white/10 transition-colors"
          title="Command palette (⌘K)"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-white/40">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <kbd className="font-mono text-[9px] text-white/30 border border-white/10 rounded px-1 py-0.5 bg-white/5">
            ⌘K
          </kbd>
        </button>

        {/* Alert sound toggle */}
        <button
          onClick={handleAudioToggle}
          className="relative p-1.5 text-white/40 hover:text-white/80 transition-colors rounded hover:bg-white/5"
          title={alertSoundEnabled ? "Mute alerts" : "Enable alert sound"}
        >
          {alertSoundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        </button>

        {/* Bell — Notification Center */}
        <div className="relative">
          <button
            ref={bellRef}
            onClick={handleBellClick}
            className="relative p-1.5 text-white/40 hover:text-white/80 transition-colors rounded hover:bg-white/5"
            title="Notifications"
          >
            <Bell size={14} />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-500 text-[8px] font-bold text-white ring-1 ring-[#080d17]">
                {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
              </span>
            )}
          </button>
          {notificationPanelOpen && <NotificationCenter />}
        </div>
      </div>
    </header>
  )
}
