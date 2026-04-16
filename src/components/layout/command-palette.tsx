import { useEffect, useMemo, useCallback, useRef } from "react"
import { Command } from "cmdk"
import {
  Search,
  Ship,
  Zap,
  Map,
  Trash2,
  Maximize2,
  FileText,
  History,
  MapPin,
} from "lucide-react"
import { useUiStore } from "@/stores/ui-store"
import { useVesselStore, selectVesselArray } from "@/stores/vessel-store"
import { useMapStore } from "@/stores/map-store"
import { useAlertStore } from "@/stores/alert-store"
import { useReplayStore } from "@/stores/replay-store"

const SESSION_KEY = "sentinel_cmd_recent"

function getRecentItems(): string[] {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function addRecentItem(id: string) {
  try {
    const items = getRecentItems().filter((i) => i !== id)
    items.unshift(id)
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(items.slice(0, 8)))
  } catch {
    // ignore
  }
}

export function CommandPalette() {
  const open = useUiStore((s) => s.commandPaletteOpen)
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen)
  const toggleReplayMode = useReplayStore((s) => s.toggleReplayMode)
  const replayMode = useReplayStore((s) => s.isReplayMode)
  const vesselsMap = useVesselStore((s) => s.vessels)
  const selectVessel = useMapStore((s) => s.selectVessel)
  const clearSelection = useMapStore((s) => s.clearSelection)
  const clearAlerts = useAlertStore((s) => s.clearAlerts)
  const overlayRef = useRef<HTMLDivElement>(null)

  const vessels = useMemo(() => Array.from(vesselsMap.values()), [vesselsMap])

  const vesselsList = useMemo(() => {
    return vessels
      .sort((a, b) => b.threatScore - a.threatScore)
      .slice(0, 50)
  }, [vessels])

  const handleSelect = useCallback(
    (value: string) => {
      addRecentItem(value)

      // Check if it's a vessel MMSI
      const vessel = vessels.find(
        (v) =>
          v.mmsi === value ||
          v.name.toLowerCase() === value.toLowerCase()
      )
      if (vessel) {
        selectVessel(vessel.mmsi)
        window.dispatchEvent(
          new CustomEvent("sentinel:fly-to-vessel", {
            detail: { mmsi: vessel.mmsi },
          })
        )
        setOpen(false)
        return
      }

      // Handle action commands
      switch (value) {
        case "action:replay":
          toggleReplayMode()
          setOpen(false)
          break
        case "action:clear-alerts":
          clearAlerts()
          setOpen(false)
          break
        case "action:fit-bounds":
          window.dispatchEvent(new CustomEvent("sentinel:fit-bounds"))
          setOpen(false)
          break
        case "action:export-brief":
          document.body.classList.add("printing-brief")
          window.print()
          document.body.classList.remove("printing-brief")
          setOpen(false)
          break
        case "action:clear-selection":
          clearSelection()
          setOpen(false)
          break
        default:
          setOpen(false)
      }
    },
    [vessels, selectVessel, toggleReplayMode, clearAlerts, clearSelection, setOpen]
  )

  // Click outside to close
  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      if (overlayRef.current && !overlayRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [open, setOpen])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Palette */}
      <div
        ref={overlayRef}
        className="relative w-full max-w-[560px] rounded-xl border border-white/[0.08] shadow-2xl overflow-hidden sentinel-cmd-palette-in"
        style={{
          background: "linear-gradient(180deg, #0e1320 0%, #0a0f1a 100%)",
        }}
      >
        <Command
          onKeyDown={(e: React.KeyboardEvent) => {
            if (e.key === "Escape") {
              e.preventDefault()
              setOpen(false)
            }
          }}
          className="sentinel-cmd"
        >
          {/* Search Input */}
          <div className="flex items-center gap-3 border-b border-white/[0.06] px-4">
            <Search size={16} className="text-white/30 shrink-0" />
            <Command.Input
              autoFocus
              placeholder="Search vessels, actions, zones…"
              className="flex-1 h-12 bg-transparent font-mono text-sm text-white/90 placeholder:text-white/25 focus:outline-none"
            />
            <kbd className="font-mono text-[9px] text-white/20 border border-white/10 rounded px-1.5 py-0.5 bg-white/5">
              ESC
            </kbd>
          </div>

          {/* Results */}
          <Command.List className="max-h-[360px] overflow-y-auto p-2">
            <Command.Empty className="flex items-center justify-center py-8">
              <span className="font-mono text-[11px] text-white/25">
                No results found
              </span>
            </Command.Empty>

            {/* Recent */}
            {getRecentItems().length > 0 && (
              <Command.Group
                heading={
                  <span className="font-mono text-[9px] text-white/25 tracking-[0.15em] uppercase px-2">
                    Recent
                  </span>
                }
              >
                {getRecentItems()
                  .slice(0, 3)
                  .map((id) => {
                    const v = vessels.find((v) => v.mmsi === id)
                    if (!v) return null
                    return (
                      <Command.Item
                        key={`recent-${id}`}
                        value={v.mmsi}
                        onSelect={handleSelect}
                        className="sentinel-cmd-item"
                      >
                        <History size={14} className="text-white/25" />
                        <span className="font-mono text-[11px] text-white/70">
                          {v.name || v.mmsi}
                        </span>
                        <span className="font-mono text-[9px] text-white/25 ml-auto">
                          {v.mmsi}
                        </span>
                      </Command.Item>
                    )
                  })}
              </Command.Group>
            )}

            {/* Vessels */}
            <Command.Group
              heading={
                <span className="font-mono text-[9px] text-white/25 tracking-[0.15em] uppercase px-2">
                  Vessels
                </span>
              }
            >
              {vesselsList.map((v) => (
                <Command.Item
                  key={v.mmsi}
                  value={`${v.name} ${v.mmsi}`}
                  onSelect={() => handleSelect(v.mmsi)}
                  className="sentinel-cmd-item"
                >
                  <Ship size={14} className="text-blue-400/60" />
                  <div className="flex-1 min-w-0">
                    <span className="font-mono text-[11px] text-white/70 truncate block">
                      {v.name || "Unknown"}
                    </span>
                  </div>
                  <span className="font-mono text-[9px] text-white/25 shrink-0">
                    {v.mmsi}
                  </span>
                  <span
                    className={`font-mono text-[9px] font-semibold ml-2 shrink-0 ${
                      v.threatScore >= 80
                        ? "text-red-400"
                        : v.threatScore >= 60
                          ? "text-orange-400"
                          : v.threatScore >= 40
                            ? "text-amber-400"
                            : "text-blue-400"
                    }`}
                  >
                    {v.threatScore}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>

            {/* Actions */}
            <Command.Group
              heading={
                <span className="font-mono text-[9px] text-white/25 tracking-[0.15em] uppercase px-2">
                  Actions
                </span>
              }
            >
              <Command.Item
                value="action:replay"
                onSelect={handleSelect}
                className="sentinel-cmd-item"
              >
                <Zap size={14} className="text-amber-400/60" />
                <span className="font-mono text-[11px] text-white/70">
                  {replayMode ? "Exit Replay Mode" : "Enter Replay Mode"}
                </span>
              </Command.Item>
              <Command.Item
                value="action:fit-bounds"
                onSelect={handleSelect}
                className="sentinel-cmd-item"
              >
                <Maximize2 size={14} className="text-emerald-400/60" />
                <span className="font-mono text-[11px] text-white/70">
                  Fit Map to Active Alerts
                </span>
              </Command.Item>
              <Command.Item
                value="action:clear-alerts"
                onSelect={handleSelect}
                className="sentinel-cmd-item"
              >
                <Trash2 size={14} className="text-red-400/60" />
                <span className="font-mono text-[11px] text-white/70">
                  Clear All Alerts
                </span>
              </Command.Item>
              <Command.Item
                value="action:export-brief"
                onSelect={handleSelect}
                className="sentinel-cmd-item"
              >
                <FileText size={14} className="text-blue-400/60" />
                <span className="font-mono text-[11px] text-white/70">
                  Export Current Brief
                </span>
              </Command.Item>
              <Command.Item
                value="action:clear-selection"
                onSelect={handleSelect}
                className="sentinel-cmd-item"
              >
                <MapPin size={14} className="text-white/30" />
                <span className="font-mono text-[11px] text-white/70">
                  Clear Vessel Selection
                </span>
              </Command.Item>
            </Command.Group>

            {/* Zones */}
            <Command.Group
              heading={
                <span className="font-mono text-[9px] text-white/25 tracking-[0.15em] uppercase px-2">
                  Zones
                </span>
              }
            >
              <Command.Item
                value="zone:strait-of-hormuz"
                onSelect={() => {
                  addRecentItem("zone:strait-of-hormuz")
                  window.dispatchEvent(
                    new CustomEvent("sentinel:fly-to-zone", {
                      detail: { zoneId: "strait-of-hormuz" },
                    })
                  )
                  setOpen(false)
                }}
                className="sentinel-cmd-item"
              >
                <Map size={14} className="text-cyan-400/60" />
                <span className="font-mono text-[11px] text-white/70">
                  Strait of Hormuz
                </span>
                <span className="font-mono text-[9px] text-white/20 ml-auto">
                  RISK ZONE
                </span>
              </Command.Item>
            </Command.Group>
          </Command.List>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <kbd className="font-mono text-[8px] text-white/20 border border-white/10 rounded px-1 py-0.5 bg-white/5">
                  ↑↓
                </kbd>
                <span className="font-mono text-[8px] text-white/15">Navigate</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="font-mono text-[8px] text-white/20 border border-white/10 rounded px-1 py-0.5 bg-white/5">
                  ⏎
                </kbd>
                <span className="font-mono text-[8px] text-white/15">Select</span>
              </span>
            </div>
            <span className="font-mono text-[8px] text-white/10">
              SENTINEL CMD v1.0
            </span>
          </div>
        </Command>
      </div>
    </div>
  )
}
