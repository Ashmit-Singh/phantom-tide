import { useEffect, useCallback } from "react"
import { useUiStore } from "@/stores/ui-store"
import { useMapStore } from "@/stores/map-store"
import { useAlertStore } from "@/stores/alert-store"
import { useReplayStore } from "@/stores/replay-store"

export interface ShortcutDef {
  key: string
  label: string
  description: string
  category: "Navigation" | "Actions" | "Panels" | "Selection"
  modifiers?: ("meta" | "ctrl" | "shift" | "alt")[]
}

export const SHORTCUT_DEFINITIONS: ShortcutDef[] = [
  { key: "?", label: "?", description: "Show keyboard shortcuts", category: "Panels" },
  { key: "r", label: "R", description: "Toggle replay mode", category: "Actions" },
  { key: "Escape", label: "Esc", description: "Clear selection / close panels", category: "Navigation" },
  { key: "l", label: "L", description: "Toggle sidebar collapsed", category: "Panels" },
  { key: "f", label: "F", description: "Fit map bounds to active alerts", category: "Actions" },
  { key: "k", label: "⌘K", description: "Open command palette", category: "Panels", modifiers: ["meta"] },
  { key: "p", label: "⌘P", description: "Print current brief", category: "Actions", modifiers: ["meta"] },
  { key: "1", label: "1–9", description: "Select Nth alert in list", category: "Selection" },
]

function isInputFocused(): boolean {
  const el = document.activeElement
  if (!el) return false
  const tag = el.tagName.toLowerCase()
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    (el as HTMLElement).isContentEditable
  )
}

export function useKeyboardShortcuts() {
  const toggleShortcutOverlay = useUiStore((s) => s.toggleShortcutOverlay)
  const setShortcutOverlayOpen = useUiStore((s) => s.setShortcutOverlayOpen)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const analyticsOpen = useUiStore((s) => s.analyticsOpen)
  const setAnalyticsOpen = useUiStore((s) => s.setAnalyticsOpen)
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen)
  const commandPaletteOpen = useUiStore((s) => s.commandPaletteOpen)
  const shortcutOverlayOpen = useUiStore((s) => s.shortcutOverlayOpen)
  const notificationPanelOpen = useUiStore((s) => s.notificationPanelOpen)
  const setNotificationPanelOpen = useUiStore((s) => s.setNotificationPanelOpen)
  const clearSelection = useMapStore((s) => s.clearSelection)
  const alerts = useAlertStore((s) => s.alerts)
  const selectVessel = useMapStore((s) => s.selectVessel)
  const toggleReplayMode = useReplayStore((s) => s.toggleReplayMode)

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey

      // Cmd+K — command palette (always works)
      if (meta && e.key === "k") {
        e.preventDefault()
        setCommandPaletteOpen(!commandPaletteOpen)
        return
      }

      // Cmd+P — print brief
      if (meta && e.key === "p") {
        e.preventDefault()
        document.body.classList.add("printing-brief")
        window.print()
        document.body.classList.remove("printing-brief")
        return
      }

      // Don't handle plain keys if input is focused
      if (isInputFocused()) return

      // Escape — cascade close
      if (e.key === "Escape") {
        e.preventDefault()
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false)
        } else if (shortcutOverlayOpen) {
          setShortcutOverlayOpen(false)
        } else if (notificationPanelOpen) {
          setNotificationPanelOpen(false)
        } else if (analyticsOpen) {
          setAnalyticsOpen(false)
        } else {
          clearSelection()
        }
        return
      }

      // ? — keyboard shortcuts overlay
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault()
        toggleShortcutOverlay()
        return
      }

      // R — toggle replay mode
      if (e.key === "r" || e.key === "R") {
        e.preventDefault()
        toggleReplayMode()
        return
      }

      // L — toggle sidebar
      if (e.key === "l" || e.key === "L") {
        e.preventDefault()
        toggleSidebar()
        return
      }

      // F — fit map bounds (placeholder, dispatches event)
      if (e.key === "f" || e.key === "F") {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent("sentinel:fit-bounds"))
        return
      }

      // 1-9 — select Nth alert
      const num = parseInt(e.key)
      if (num >= 1 && num <= 9) {
        e.preventDefault()
        const alert = alerts[num - 1]
        if (alert) {
          selectVessel(alert.vesselMmsi)
        }
        return
      }
    },
    [
      commandPaletteOpen,
      shortcutOverlayOpen,
      notificationPanelOpen,
      analyticsOpen,
      alerts,
      setAnalyticsOpen,
      setCommandPaletteOpen,
      setShortcutOverlayOpen,
      setNotificationPanelOpen,
      toggleShortcutOverlay,
      toggleReplayMode,
      toggleSidebar,
      clearSelection,
      selectVessel,
    ]
  )

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])
}
