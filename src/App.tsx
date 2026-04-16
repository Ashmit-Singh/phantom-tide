import { lazy, Suspense } from "react"
import { AppShell } from "./components/layout/app-shell"
import { SentinelErrorBoundary } from "./components/layout/sentinel-error-boundary"
import { LazyMaritimeMap } from "./components/map/lazy-maritime-map"
import { IntelBriefPanel } from "./components/panels/intel-brief-panel"
import { ReplayControlPanel } from "./components/replay/replay-control-panel"
import { ThreatFeed } from "./components/panels/threat-feed"
import { useVesselWebSocket } from "./hooks/use-vessel-websocket"
import { useAISStreamLive } from "./hooks/use-aisstream-live"
import { useGroundTruthPoller } from "./hooks/use-ground-truth-poller"
import { useAudioAlerts } from "./hooks/use-audio-alerts"
import { useMapRuntimeStore } from "./stores/map-runtime-store"
import { useReplayStore } from "./stores/replay-store"
import { useUiStore } from "./stores/ui-store"
import { Toaster } from "sonner"

const AnalyticsPanel = lazy(() =>
  import("./components/panels/analytics-panel").then((module) => ({
    default: module.AnalyticsPanel,
  })),
)

export default function App() {
  const map = useMapRuntimeStore((state) => state.map)
  const analyticsOpen = useUiStore((state) => state.analyticsOpen)
  const setAnalyticsOpen = useUiStore((state) => state.setAnalyticsOpen)
  const isReplayMode = useReplayStore((state) => state.isReplayMode)
  const rawAISKey = import.meta.env.VITE_AISSTREAM_KEY as string | undefined
  const hasAISStreamKey = Boolean(rawAISKey && !rawAISKey.startsWith("your_"))

  useVesselWebSocket(map, !hasAISStreamKey)

  // ── Dual-Engine Data Pipeline ───────────────────────────────────────
  // Engine 1: AISstream live WebSocket (activates only with VITE_AISSTREAM_KEY)
  useAISStreamLive()
  // Engine 2: Ground truth poller (VesselFinder API or mock fallback)
  useGroundTruthPoller()
  // Audio + toast bridge: fires sounds and notifications on new/escalated alerts
  useAudioAlerts()

  return (
    <>
      <AppShell>
        <div className="absolute inset-0">
          <div className="relative flex-1">
            <SentinelErrorBoundary region="map">
              <LazyMaritimeMap />
            </SentinelErrorBoundary>
            <SentinelErrorBoundary region="sidebar">
              <ThreatFeed />
            </SentinelErrorBoundary>
            <SentinelErrorBoundary region="brief">
              {isReplayMode ? <ReplayControlPanel /> : <IntelBriefPanel />}
            </SentinelErrorBoundary>
            {analyticsOpen ? (
              <div className="absolute inset-0 z-40 bg-[#060910]/92 backdrop-blur-sm">
                <Suspense fallback={<div className="h-full w-full animate-pulse bg-[#060910]" />}>
                  <AnalyticsPanel onClose={() => setAnalyticsOpen(false)} />
                </Suspense>
              </div>
            ) : null}
          </div>
        </div>
      </AppShell>

      <Toaster
        position="top-right"
        theme="dark"
        toastOptions={{
          style: {
            background: "#0e1320",
            border: "1px solid rgba(255,255,255,0.08)",
            color: "#e2e8f0",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: "12px",
          },
        }}
        offset={96}
        richColors
        closeButton
      />
    </>
  )
}
