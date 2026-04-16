import React from "react"
import { AppSidebar } from "./app-sidebar"
import { SentinelNavbar } from "./sentinel-navbar"
import { RiskTicker } from "./risk-ticker"
import { CommandPalette } from "./command-palette"
import { KeyboardShortcutsOverlay } from "./keyboard-shortcuts-overlay"
import { ReplayScrubber } from "@/components/replay/replay-scrubber"
import { ReplayBanner } from "@/components/replay/replay-banner"
import { SentinelErrorBoundary } from "@/components/layout/sentinel-error-boundary"
import { useUiStore } from "@/stores/ui-store"
import { useReplayStore } from "@/stores/replay-store"
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts"
import { useReplayEngine } from "@/hooks/use-replay-engine"

export function AppShell({ children }: { children: React.ReactNode }) {
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const isReplayMode = useReplayStore((s) => s.isReplayMode)

  // Register global keyboard shortcuts
  useKeyboardShortcuts()

  // Activate replay engine
  useReplayEngine()

  // Compute top offset: navbar(48) + ticker(36) + optional replay banner(28)
  const topOffset = isReplayMode ? 112 : 84

  return (
    <div className="sentinel-app-shell flex h-screen w-full overflow-hidden bg-background text-foreground">
      {/* Fixed Navbar + Ticker at top */}
      <div className="fixed top-0 left-0 right-0 z-50">
        <SentinelErrorBoundary region="nav">
          <SentinelNavbar />
        </SentinelErrorBoundary>
        <RiskTicker />
      </div>

      {/* Replay banner (below ticker, above content) */}
      <ReplayBanner />

      {/* Sidebar — offset below navbar+ticker (+replay banner if active) */}
      <div className="h-screen relative z-20 transition-all duration-300" style={{ paddingTop: topOffset }}>
        <AppSidebar isOpen={!sidebarCollapsed} onToggle={toggleSidebar} />
      </div>

      {/* Main Content Area */}
      <div
        className="flex flex-col flex-1 min-w-0 overflow-hidden relative transition-all duration-300"
        style={{ paddingTop: topOffset, paddingBottom: isReplayMode ? 64 : 0 }}
      >
        <main className="flex-1 relative overflow-hidden">
          {children}
        </main>
      </div>

      {/* Replay Scrubber (fixed bottom) */}
      {isReplayMode && <ReplayScrubber />}

      {/* Overlays */}
      <CommandPalette />
      <KeyboardShortcutsOverlay />
    </div>
  )
}
