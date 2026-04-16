import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useShallow } from "zustand/react/shallow"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Filter, LoaderCircle, Radar, Search } from "lucide-react"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useKeyboardNav } from "@/hooks/use-keyboard-nav"
import { useSearchParams } from "@/hooks/use-search-params"
import {
  ALERT_LEVELS,
  enrichAlerts,
  fuzzyMatch,
  getScoreBadgeColor,
  getSeverityAccent,
  sortAlerts,
  type EnrichedAlert,
} from "@/lib/alert-feed"
import { cn, timeAgo } from "@/lib/utils"
import { useAlertStore } from "@/stores/alert-store"
import { useMapStore } from "@/stores/map-store"
import { useReplayStore } from "@/stores/replay-store"
import { useVesselStore } from "@/stores/vessel-store"
import { AlertSortMode } from "@/types/alerts"
import { ThreatLevel } from "@/types/vessel"

const CARD_HEIGHT = 100

function formatFlag(flag: string) {
  if (!flag || flag.length !== 2) {
    return flag || "UN"
  }

  return flag
    .toUpperCase()
    .split("")
    .map((character) => String.fromCodePoint(127397 + character.charCodeAt(0)))
    .join("")
}

function formatCoordinates([longitude, latitude]: [number, number]) {
  return `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`
}

function parseSortMode(value: string | null): AlertSortMode {
  return value === "time" || value === "zone" ? value : "score"
}

function parseSeverityFilter(value: string | null) {
  if (!value) {
    return [] as ThreatLevel[]
  }

  return value
    .split(",")
    .filter((item): item is ThreatLevel => item === "CRITICAL" || item === "HIGH" || item === "MEDIUM" || item === "LOW")
}

function getActiveFilterCount(levels: ThreatLevel[], query: string) {
  return levels.length + (query.trim() ? 1 : 0)
}

function PulseDot({ active, reconnecting }: { active: boolean; reconnecting: boolean }) {
  return (
    <span
      className={cn(
        "relative inline-flex h-2.5 w-2.5 rounded-full",
        active ? "bg-[#1D9E75]" : reconnecting ? "bg-[#EF9F27]" : "bg-slate-600",
      )}
    >
      {active ? <span className="absolute inset-0 rounded-full animate-ping bg-[#1D9E75]/70" /> : null}
    </span>
  )
}

function SidebarHeader({
  activeCount,
  wsStatus,
  lastUpdateTimestamp,
  stale,
}: {
  activeCount: number
  wsStatus: string
  lastUpdateTimestamp: number | null
  stale: boolean
}) {
  return (
    <div className="flex h-12 items-center justify-between border-b border-white/7 px-4">
      <div className="flex items-center gap-2">
        <PulseDot active={wsStatus === "connected"} reconnecting={wsStatus === "reconnecting"} />
        <div className="flex flex-col">
          <span className="font-mono text-[11px] tracking-[0.18em] text-slate-400">SENTINEL / ALERTS</span>
          <span className={cn("font-mono text-[10px] text-slate-500", stale && "text-[#EF9F27]")}>
            {lastUpdateTimestamp ? `Last update ${timeAgo(lastUpdateTimestamp)}` : "Awaiting stream"}
          </span>
        </div>
      </div>
      <span className="font-mono text-[11px] text-slate-500">{activeCount} ACTIVE</span>
    </div>
  )
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] transition",
        active
          ? "border-[#378ADD] bg-[#378ADD]/15 text-[#9FCCF5]"
          : "border-white/8 bg-white/[0.03] text-slate-400 hover:border-white/15 hover:text-slate-200",
      )}
    >
      {children}
    </button>
  )
}

function FeedEmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center">
      <div className="relative mb-5 flex h-24 w-24 items-center justify-center rounded-full border border-white/8 bg-white/[0.02]">
        <Radar className="h-10 w-10 animate-radar-sweep text-slate-500" />
        <div className="absolute h-24 w-24 rounded-full border border-[#378ADD]/20" />
      </div>
      <p className="text-sm font-medium text-slate-200">
        {filtered ? "No alerts match the current filters" : "Monitoring AIS stream — no anomalies detected"}
      </p>
      <p className="mt-2 text-xs text-slate-500">
        {filtered ? "Try widening the threat level or search filters." : "The triage rail will populate as vessels drift into anomalous behavior."}
      </p>
    </div>
  )
}

function FeedSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 3 }).map(() => (
        <div key={crypto.randomUUID()} className="h-20 animate-pulse rounded-md border border-white/7 bg-white/[0.03]" />
      ))}
    </div>
  )
}

function ReconnectingBanner() {
  return (
    <div className="flex items-center gap-2 border-b border-[#EF9F27]/25 bg-[#EF9F27]/10 px-4 py-2 text-[11px] font-medium text-[#F7C561]">
      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
      <span>⚠ Stream interrupted — reconnecting…</span>
    </div>
  )
}

function AlertScoreBadge({ score }: { score: number }) {
  const [displayScore, setDisplayScore] = useState(score)
  const [previousScore, setPreviousScore] = useState<number | null>(null)

  useEffect(() => {
    if (score === displayScore) {
      return
    }

    setPreviousScore(displayScore)
    setDisplayScore(score)

    const timeout = window.setTimeout(() => {
      setPreviousScore(null)
    }, 300)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [displayScore, score])

  return (
    <div
      className="relative flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-medium text-white transition-colors duration-300"
      style={{ backgroundColor: getScoreBadgeColor(score) }}
      aria-label={`Risk score ${score}`}
    >
      {previousScore !== null ? (
        <span className="absolute inset-0 flex items-center justify-center animate-[alert-score-out_300ms_ease_forwards]">
          {previousScore}
        </span>
      ) : null}
      <span className={cn(previousScore !== null && "animate-[alert-score-in_300ms_ease_forwards]")}>{displayScore}</span>
    </div>
  )
}

interface AlertCardProps {
  alert: EnrichedAlert
  selected: boolean
  sticky?: boolean
  animateIn?: boolean
  onSelect: (alert: EnrichedAlert) => void
  tabIndex?: number
  onFocus?: () => void
  onKeyDown?: (event: ReactKeyboardEvent<HTMLElement>) => void
  "data-alert-index"?: number
}

const AlertCard = memo(function AlertCard({
  alert,
  selected,
  sticky = false,
  animateIn = false,
  onSelect,
  tabIndex,
  onFocus,
  onKeyDown,
  "data-alert-index": dataAlertIndex,
}: AlertCardProps) {
  const accent = getSeverityAccent(alert.threatLevel)

  return (
    <article
      role="article"
      aria-label={`${alert.vesselName} — threat level ${alert.threatLevel}`}
      className={cn(
        "group relative h-20 w-full cursor-pointer rounded-r-md border border-white/6 px-3 py-2 text-left outline-none transition-[border,background-color,transform] duration-200 focus-visible:ring-2 focus-visible:ring-[#378ADD]",
        sticky && "shadow-[0_10px_30px_rgba(0,0,0,0.25)]",
        selected ? "border-l-[6px]" : "border-l-4",
        animateIn && "animate-[alert-card-in_200ms_ease-out]",
      )}
      style={{
        borderLeftColor: accent.border,
        backgroundColor: selected ? accent.background.replace("0.06", "0.09") : accent.background,
      }}
      onClick={() => onSelect(alert)}
      tabIndex={tabIndex}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      data-alert-index={dataAlertIndex}
    >
      <div className="flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium text-slate-100">{alert.vesselName}</div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500">{alert.vesselMmsi}</div>
          </div>
          <AlertScoreBadge score={Math.round(alert.threatScoreAtTime)} />
        </div>

        <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
          <span>{timeAgo(alert.lastSignalAt)}</span>
          <span>{alert.zone}</span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-sm">{formatFlag(alert.flag)}</span>
            <span className="truncate rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] uppercase tracking-[0.16em] text-slate-300">
              {alert.category.replaceAll("_", " ")}
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-500">{formatCoordinates(alert.location)}</span>
        </div>
      </div>
    </article>
  )
})

export function ThreatFeed() {
  const liveAlerts = useAlertStore((state) => state.alerts)
  const isReplayMode = useReplayStore((state) => state.isReplayMode)
  const replayFrame = useReplayStore((state) => state.currentFrame)
  const vessels = useVesselStore(useShallow((state) => state.vessels))
  const wsStatus = useVesselStore((state) => state.wsStatus)
  const lastUpdateTimestamp = useVesselStore((state) => state.lastUpdateTimestamp)
  const isDataStale = useVesselStore((state) => state.isDataStale)
  const selectedVesselMmsi = useMapStore((state) => state.selectedVesselMmsi)
  const selectVessel = useMapStore((state) => state.selectVessel)
  const clearSelection = useMapStore((state) => state.clearSelection)
  const setSelectedReplayAlertId = useReplayStore((state) => state.setSelectedAlertId)
  const [searchParams, setSearchParams] = useSearchParams()
  const [searchInput, setSearchInput] = useState(searchParams.get("alertSearch") || "")
  const debouncedSearch = useDebouncedValue(searchInput, 150)
  const scrollParentRef = useRef<HTMLDivElement>(null)
  const feedRef = useRef<HTMLDivElement>(null)
  const newAlertIdsRef = useRef<Set<string>>(new Set())
  const hasInitializedAlertIdsRef = useRef(false)
  const [animatedAlertIds, setAnimatedAlertIds] = useState<Set<string>>(new Set())
  const alerts = isReplayMode ? replayFrame?.active_alerts || [] : liveAlerts

  const selectedLevels = useMemo(() => parseSeverityFilter(searchParams.get("alertLevels")), [searchParams])
  const sortMode = useMemo(() => parseSortMode(searchParams.get("alertSort")), [searchParams])

  useEffect(() => {
    const nextQuery = searchParams.get("alertSearch") || ""
    if (nextQuery !== searchInput) {
      setSearchInput(nextQuery)
    }
  }, [searchInput, searchParams])

  useEffect(() => {
    const currentSearch = searchParams.get("alertSearch") || ""
    if (debouncedSearch === currentSearch) {
      return
    }

    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (debouncedSearch.trim()) {
        next.set("alertSearch", debouncedSearch.trim())
      } else {
        next.delete("alertSearch")
      }
      return next
    })
  }, [debouncedSearch, searchParams, setSearchParams])

  useEffect(() => {
    if (!hasInitializedAlertIdsRef.current) {
      newAlertIdsRef.current = new Set(alerts.map((alert) => alert.id))
      hasInitializedAlertIdsRef.current = true
      return
    }

    const previousIds = newAlertIdsRef.current
    const incomingIds = alerts.filter((alert) => !previousIds.has(alert.id)).map((alert) => alert.id)

    if (incomingIds.length > 0) {
      setAnimatedAlertIds((current) => new Set([...current, ...incomingIds]))
      const timeout = window.setTimeout(() => {
        setAnimatedAlertIds((current) => {
          const next = new Set(current)
          incomingIds.forEach((id) => next.delete(id))
          return next
        })
      }, 220)

      newAlertIdsRef.current = new Set(alerts.map((alert) => alert.id))
      return () => window.clearTimeout(timeout)
    }

    newAlertIdsRef.current = new Set(alerts.map((alert) => alert.id))
  }, [alerts])
  const enrichedAlerts = useMemo(() => enrichAlerts(alerts, vessels), [alerts, vessels])

  const filteredAlerts = useMemo(() => {
    const visibleAlerts = selectedLevels.length
      ? enrichedAlerts.filter((alert) => selectedLevels.includes(alert.severity))
      : enrichedAlerts

    const searchedAlerts = visibleAlerts.filter(
      (alert) => fuzzyMatch(debouncedSearch, alert.vesselName) || fuzzyMatch(debouncedSearch, alert.vesselMmsi),
    )

    return sortAlerts(searchedAlerts, sortMode)
  }, [debouncedSearch, enrichedAlerts, selectedLevels, sortMode])

  const selectedAlert = useMemo(
    () => enrichedAlerts.find((alert) => alert.vesselMmsi === selectedVesselMmsi) || null,
    [enrichedAlerts, selectedVesselMmsi],
  )

  const listAlerts = useMemo(
    () => filteredAlerts.filter((alert) => alert.id !== selectedAlert?.id),
    [filteredAlerts, selectedAlert?.id],
  )

  const handleSelectAlert = useCallback(
    (alert: EnrichedAlert) => {
      if (isReplayMode) {
        setSelectedReplayAlertId(alert.id)
      }
      selectVessel(alert.vesselMmsi)
      scrollParentRef.current?.scrollTo({ top: 0, behavior: "smooth" })
    },
    [isReplayMode, selectVessel, setSelectedReplayAlertId],
  )

  const { focusedIndex, getItemProps } = useKeyboardNav(feedRef, listAlerts, handleSelectAlert, clearSelection)

  const useVirtual = listAlerts.length > 50
  const virtualizer = useVirtualizer({
    count: listAlerts.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => CARD_HEIGHT,
    overscan: 5,
  })

  useEffect(() => {
    if (!useVirtual || listAlerts.length === 0) {
      return
    }

    virtualizer.scrollToIndex(focusedIndex, { align: "auto" })
    window.requestAnimationFrame(() => {
      const focusedCard = feedRef.current?.querySelector<HTMLElement>(`[data-alert-index="${focusedIndex}"]`)
      focusedCard?.focus()
    })
  }, [focusedIndex, listAlerts.length, useVirtual, virtualizer])

  useEffect(() => {
    if (!selectedAlert) {
      return
    }

    scrollParentRef.current?.scrollTo({ top: 0, behavior: "smooth" })
  }, [selectedAlert?.id])

  const activeFilterCount = getActiveFilterCount(selectedLevels, debouncedSearch)
  const stale = isDataStale || (!!lastUpdateTimestamp && Date.now() - lastUpdateTimestamp > 120_000)
  const isLoading = (wsStatus === "idle" || wsStatus === "connecting") && enrichedAlerts.length === 0
  const isReconnecting = wsStatus === "reconnecting"

  const updateLevels = (levels: ThreatLevel[]) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (levels.length === 0 || levels.length === 4) {
        next.delete("alertLevels")
      } else {
        next.set("alertLevels", levels.join(","))
      }
      return next
    })
  }

  const handleLevelToggle = (level: ThreatLevel | "ALL") => {
    if (level === "ALL") {
      updateLevels([])
      return
    }

    const nextLevels = selectedLevels.includes(level)
      ? selectedLevels.filter((item) => item !== level)
      : [...selectedLevels, level]

    updateLevels(nextLevels)
  }

  const handleSortChange = (nextSort: AlertSortMode) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (nextSort === "score") {
        next.delete("alertSort")
      } else {
        next.set("alertSort", nextSort)
      }
      return next
    })
  }

  return (
    <aside className="absolute left-0 top-0 bottom-0 z-20 hidden w-[320px] flex-col border-r border-white/7 bg-[#0a0d14] text-slate-100 shadow-[24px_0_60px_rgba(0,0,0,0.28)] md:flex">
      <SidebarHeader activeCount={enrichedAlerts.length} wsStatus={wsStatus} lastUpdateTimestamp={lastUpdateTimestamp} stale={stale} />

      {isReconnecting ? <ReconnectingBanner /> : null}

      <div className="border-b border-white/7 px-4 py-3">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search vessel or MMSI"
              className="h-9 w-full rounded-md border border-white/8 bg-white/[0.04] pl-9 pr-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-[#378ADD] focus:ring-1 focus:ring-[#378ADD]"
            />
          </div>

          <div className="relative flex h-9 w-9 items-center justify-center rounded-md border border-white/8 bg-white/[0.04] text-slate-400">
            <Filter className="h-4 w-4" />
            {activeFilterCount > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#378ADD] px-1 text-[10px] font-semibold text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </div>
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {ALERT_LEVELS.map((level) => (
            <FilterPill
              key={level}
              active={level === "ALL" ? selectedLevels.length === 0 : selectedLevels.includes(level)}
              onClick={() => handleLevelToggle(level)}
            >
              {level}
            </FilterPill>
          ))}
        </div>

        <div className="flex gap-2">
          <FilterPill active={sortMode === "score"} onClick={() => handleSortChange("score")}>
            SCORE DESC
          </FilterPill>
          <FilterPill active={sortMode === "time"} onClick={() => handleSortChange("time")}>
            TIME DESC
          </FilterPill>
          <FilterPill active={sortMode === "zone"} onClick={() => handleSortChange("zone")}>
            ZONE
          </FilterPill>
        </div>
      </div>

      {isLoading ? (
        <div className="flex-1 overflow-y-auto">
          <FeedSkeleton />
        </div>
      ) : filteredAlerts.length === 0 && !selectedAlert ? (
        <FeedEmptyState filtered={enrichedAlerts.length > 0} />
      ) : (
        <div ref={scrollParentRef} className="flex-1 overflow-y-auto">
          <div ref={feedRef} role="feed" aria-label="Active vessel alerts" className="relative px-3 py-3">
            {selectedAlert ? (
              <div className="sticky top-0 z-10 mb-3 bg-[#0a0d14] pb-1">
                <AlertCard
                  alert={selectedAlert}
                  selected
                  sticky
                  animateIn={animatedAlertIds.has(selectedAlert.id)}
                  onSelect={handleSelectAlert}
                  tabIndex={0}
                  onFocus={() => undefined}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault()
                      clearSelection()
                    }
                  }}
                  data-alert-index={-1}
                />
              </div>
            ) : null}

            {useVirtual ? (
              <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}>
                {virtualizer.getVirtualItems().map((virtualItem) => {
                  const alert = listAlerts[virtualItem.index]
                  if (!alert) {
                    return null
                  }

                  return (
                    <div
                      key={alert.id}
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        transform: `translateY(${virtualItem.start}px)`,
                      }}
                    >
                      <AlertCard
                        alert={alert}
                        selected={selectedAlert?.id === alert.id}
                        animateIn={animatedAlertIds.has(alert.id)}
                        onSelect={handleSelectAlert}
                        tabIndex={getItemProps(virtualItem.index).tabIndex}
                        onFocus={getItemProps(virtualItem.index).onFocus}
                        onKeyDown={getItemProps(virtualItem.index).onKeyDown}
                        data-alert-index={getItemProps(virtualItem.index)["data-alert-index"]}
                      />
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {listAlerts.map((alert, index) => {
                  const itemProps = getItemProps(index)
                  return (
                    <AlertCard
                      key={alert.id}
                      alert={alert}
                      selected={selectedAlert?.id === alert.id}
                      animateIn={animatedAlertIds.has(alert.id)}
                      onSelect={handleSelectAlert}
                      tabIndex={itemProps.tabIndex}
                      onFocus={itemProps.onFocus}
                      onKeyDown={itemProps.onKeyDown}
                      data-alert-index={itemProps["data-alert-index"]}
                    />
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}
