import { useCallback, useMemo, useState, type ReactNode } from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  Activity,
  Clock,
  Crosshair,
  GitCompare,
  NavigationOff,
  ShieldAlert,
  X,
} from "lucide-react"
import { closestZoneName } from "@/data/anomaly-engine"
import { useAlertStore } from "@/stores/alert-store"
import { useMapStore } from "@/stores/map-store"
import { useReconciliationStore } from "@/stores/reconciliation-store"
import { useVesselStore, selectDarkVessels, selectVesselArray } from "@/stores/vessel-store"
import type { TimeRange } from "@/types/analytics"

const THREAT_COLORS = {
  critical: "#e24b4a",
  high: "#ef9f27",
  medium: "#378add",
  low: "#1d9e75",
} as const

const GRID_STROKE = "rgba(255,255,255,0.08)"
const tooltipStyle = {
  backgroundColor: "#101522",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: "10px",
  fontSize: "11px",
  fontFamily: "'JetBrains Mono', monospace",
}

const RANGE_MS: Record<TimeRange, number> = {
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
}

const BUCKET_MS: Record<TimeRange, number> = {
  "1h": 5 * 60 * 1000,
  "6h": 30 * 60 * 1000,
  "24h": 60 * 60 * 1000,
  "7d": 24 * 60 * 60 * 1000,
}

const ZONE_ORDER = [
  "Gulf of Guinea",
  "Caribbean",
  "Malacca",
  "Persian Gulf",
  "East Med",
  "Other",
] as const

function timeRangeLabel(range: TimeRange) {
  if (range === "1h") return "last 1h"
  if (range === "6h") return "last 6h"
  if (range === "24h") return "last 24h"
  return "last 7d"
}

function formatBucketLabel(timestamp: number, range: TimeRange) {
  const date = new Date(timestamp)
  if (range === "7d") {
    return date.toLocaleDateString([], { month: "short", day: "numeric" })
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: range === "1h" ? "2-digit" : undefined,
  })
}

function normaliseZone(zone: string) {
  if (zone === "Strait of Hormuz" || zone === "Persian Gulf") return "Persian Gulf"
  if (zone === "Malacca Strait") return "Malacca"
  if (zone === "East Mediterranean") return "East Med"
  if (zone === "Caribbean" || zone === "Gulf of Guinea") return zone
  return "Other"
}

function severityFill(score: number) {
  if (score >= 80) return THREAT_COLORS.critical
  if (score >= 60) return THREAT_COLORS.high
  if (score >= 40) return THREAT_COLORS.medium
  return THREAT_COLORS.low
}

function EmptyChartState({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center text-center text-xs text-white/35">
      {label}
    </div>
  )
}

function SkeletonChart() {
  return <div className="h-full animate-pulse rounded-xl bg-white/[0.04]" />
}

function TimeRangeSelector({
  value,
  onChange,
}: {
  value: TimeRange
  onChange: (range: TimeRange) => void
}) {
  const ranges: TimeRange[] = ["1h", "6h", "24h", "7d"]
  return (
    <div className="flex gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1">
      {ranges.map((range) => (
        <button
          key={range}
          onClick={() => onChange(range)}
          className={`rounded-md px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] transition ${
            range === value
              ? "bg-[#378add]/18 text-[#9fccf5]"
              : "text-white/35 hover:bg-white/[0.05] hover:text-white/65"
          }`}
        >
          {range}
        </button>
      ))}
    </div>
  )
}

function KPICard({
  title,
  value,
  accent,
  icon: Icon,
}: {
  title: string
  value: string | number
  accent: string
  icon: React.ComponentType<{ size?: number; className?: string }>
}) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[#0a0d14] p-4 shadow-[0_12px_36px_rgba(0,0,0,0.2)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">{title}</p>
          <p className="mt-2 font-mono text-3xl text-white/90">{value}</p>
        </div>
        <div className="rounded-xl p-2.5" style={{ backgroundColor: `${accent}20`, color: accent }}>
          <Icon size={18} />
        </div>
      </div>
    </div>
  )
}

function ChartCard({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: React.ComponentType<{ size?: number; className?: string }>
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-white/[0.06] bg-[#0a0d14] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.2)]">
      <div className="mb-4 flex items-center gap-2">
        <Icon size={14} className="text-white/35" />
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">{title}</h3>
      </div>
      <div className="h-72">{children}</div>
    </section>
  )
}

function buildAlertTimeline(
  alerts: ReturnType<typeof useAlertStore.getState>["alerts"],
  range: TimeRange,
  now: number,
) {
  const start = now - RANGE_MS[range]
  const bucketSize = BUCKET_MS[range]
  const bucketCount = Math.ceil((now - start) / bucketSize)
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const ts = start + index * bucketSize
    return {
      hour: formatBucketLabel(ts, range),
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    }
  })

  for (const alert of alerts) {
    if (alert.timestamp < start || alert.timestamp > now) continue
    const idx = Math.min(
      buckets.length - 1,
      Math.max(0, Math.floor((alert.timestamp - start) / bucketSize)),
    )

    if (alert.severity === "CRITICAL") buckets[idx].critical += 1
    if (alert.severity === "HIGH") buckets[idx].high += 1
    if (alert.severity === "MEDIUM") buckets[idx].medium += 1
    if (alert.severity === "LOW") buckets[idx].low += 1
  }

  return buckets
}

function buildAgreementData(
  points: ReturnType<typeof useReconciliationStore.getState>["agreementHistory"],
  range: TimeRange,
  now: number,
) {
  const start = now - RANGE_MS[range]
  return points
    .filter((point) => point.timestamp >= start)
    .map((point) => ({
      date: formatBucketLabel(point.timestamp, range),
      agreement: Math.round(point.agreement),
    }))
}

interface AnalyticsPanelProps {
  onClose: () => void
}

export function AnalyticsPanel({ onClose }: AnalyticsPanelProps) {
  const vessels = useVesselStore(selectVesselArray)
  const darkVessels = useVesselStore(selectDarkVessels)
  const wsStatus = useVesselStore((state) => state.wsStatus)
  const alerts = useAlertStore((state) => state.alerts)
  const agreementHistory = useReconciliationStore((state) => state.agreementHistory)
  const rawVsReconciledAll = useReconciliationStore((state) => state.rawVsReconciled)
  const selectedMmsi = useMapStore((state) => state.selectedVesselMmsi)
  const selectVessel = useMapStore((state) => state.selectVessel)
  const [timeRange, setTimeRange] = useState<TimeRange>("24h")

  const now = Date.now()
  const start = now - RANGE_MS[timeRange]
  const isLoading = vessels.length === 0 && (wsStatus === "idle" || wsStatus === "connecting")

  const alertTimeline = useMemo(
    () => buildAlertTimeline(alerts, timeRange, now),
    [alerts, now, timeRange],
  )

  const anomalyDistribution = useMemo(
    () =>
      Array.from({ length: 10 }, (_, index) => {
        const min = index * 10
        const max = min + 10
        const count = vessels.filter((vessel) => {
          const score = vessel.anomalyScore
          return index === 9 ? score >= min && score <= 100 : score >= min && score < max
        }).length

        return {
          score_range: `${min}-${max}`,
          count,
          fill: min >= 70 ? THREAT_COLORS.critical : min >= 40 ? THREAT_COLORS.high : THREAT_COLORS.low,
        }
      }),
    [vessels],
  )

  const darkEventsByZone = useMemo(() => {
    const counts = new Map<string, number>(ZONE_ORDER.map((zone) => [zone, 0]))
    for (const vessel of darkVessels) {
      const zone = normaliseZone(closestZoneName(vessel.position[1], vessel.position[0]))
      counts.set(zone, (counts.get(zone) ?? 0) + 1)
    }

    return ZONE_ORDER.map((zone) => ({
      zone,
      events: counts.get(zone) ?? 0,
      fill: zone === "Persian Gulf" ? THREAT_COLORS.critical : zone === "Malacca" ? "#8b5cf6" : THREAT_COLORS.high,
    }))
  }, [darkVessels])

  const topRiskyVessels = useMemo(
    () =>
      [...vessels]
        .sort((left, right) => right.threatScore - left.threatScore)
        .slice(0, 10)
        .map((vessel) => ({
          name: vessel.name.length > 18 ? `${vessel.name.slice(0, 16)}…` : vessel.name,
          mmsi: vessel.mmsi,
          score: Math.round(vessel.threatScore),
          flag: vessel.flag,
          fill: severityFill(vessel.threatScore),
        })),
    [vessels],
  )

  const agreementData = useMemo(
    () => buildAgreementData(agreementHistory, timeRange, now),
    [agreementHistory, now, timeRange],
  )

  const focusMmsi = selectedMmsi || topRiskyVessels[0]?.mmsi || null

  const rawVsReconciledData = useMemo(() => {
    if (!focusMmsi) return []
    return (rawVsReconciledAll[focusMmsi] || [])
      .filter((point) => point.timestamp >= start)
      .map((point) => ({
        timestamp: formatBucketLabel(point.timestamp, timeRange),
        raw_score: Math.round(point.raw),
        reconciled_score: Math.round(point.reconciled),
      }))
  }, [focusMmsi, rawVsReconciledAll, start, timeRange])

  const activeAlerts = useMemo(
    () => alerts.filter((alert) => alert.timestamp >= start),
    [alerts, start],
  )

  const handleVesselClick = useCallback(
    (entry: { mmsi?: string }) => {
      if (entry.mmsi) {
        selectVessel(entry.mmsi)
      }
    },
    [selectVessel],
  )

  const latestAgreement =
    agreementData.length > 0 ? `${agreementData[agreementData.length - 1].agreement}%` : "N/A"

  return (
    <div className="h-full overflow-y-auto bg-[#060910] p-4 md:p-6">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl bg-[#378add]/12 p-3 text-[#9fccf5]">
              <Activity size={20} />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-[0.12em] text-white/90">SENTINEL ANALYTICS</h1>
              <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.18em] text-white/35">
                Dual-engine intelligence overview · {timeRangeLabel(timeRange)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <TimeRangeSelector value={timeRange} onChange={setTimeRange} />
            <button
              onClick={onClose}
              className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2 text-white/55 transition hover:bg-white/[0.06] hover:text-white/85"
              aria-label="Close analytics"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KPICard title="Tracked vessels" value={vessels.length} accent="#378add" icon={Activity} />
          <KPICard title="Dark events" value={darkVessels.length} accent="#e24b4a" icon={NavigationOff} />
          <KPICard
            title="High / critical alerts"
            value={activeAlerts.filter((alert) => alert.severity === "HIGH" || alert.severity === "CRITICAL").length}
            accent="#ef9f27"
            icon={ShieldAlert}
          />
          <KPICard title="Engine agreement" value={latestAgreement} accent="#1d9e75" icon={GitCompare} />
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <ChartCard
                key={index}
                title="Loading"
                icon={Activity}
              >
                <SkeletonChart />
              </ChartCard>
            ))}
          </div>
        ) : vessels.length === 0 && alerts.length === 0 ? (
          <div className="flex min-h-[50vh] items-center justify-center rounded-2xl border border-white/[0.06] bg-[#0a0d14] text-center text-sm text-white/35">
            No data in selected time range
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard title="Alert Timeline" icon={Clock}>
              {alertTimeline.length === 0 ? (
                <EmptyChartState label="No alerts in selected time range" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={alertTimeline} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                    <XAxis dataKey="hour" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area type="monotone" dataKey="critical" stackId="alerts" stroke={THREAT_COLORS.critical} fill={THREAT_COLORS.critical} fillOpacity={0.28} />
                    <Area type="monotone" dataKey="high" stackId="alerts" stroke={THREAT_COLORS.high} fill={THREAT_COLORS.high} fillOpacity={0.22} />
                    <Area type="monotone" dataKey="medium" stackId="alerts" stroke={THREAT_COLORS.medium} fill={THREAT_COLORS.medium} fillOpacity={0.18} />
                    <Area type="monotone" dataKey="low" stackId="alerts" stroke={THREAT_COLORS.low} fill={THREAT_COLORS.low} fillOpacity={0.14} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="Anomaly Score Distribution" icon={Crosshair}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={anomalyDistribution} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="score_range" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {anomalyDistribution.map((entry) => (
                      <Cell key={entry.score_range} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Dark Events by Zone" icon={NavigationOff}>
              {darkEventsByZone.every((entry) => entry.events === 0) ? (
                <EmptyChartState label="No dark-zone events in selected time range" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={darkEventsByZone} cx="50%" cy="50%" outerRadius="70%">
                    <PolarGrid stroke={GRID_STROKE} />
                    <PolarAngleAxis dataKey="zone" stroke="#94a3b8" fontSize={10} />
                    <PolarRadiusAxis stroke="#475569" fontSize={8} />
                    <Radar dataKey="events" stroke="#ef9f27" fill="#ef9f27" fillOpacity={0.22} strokeWidth={2} />
                    <Tooltip contentStyle={tooltipStyle} />
                  </RadarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="Top 10 Risky Vessels" icon={ShieldAlert}>
              {topRiskyVessels.length === 0 ? (
                <EmptyChartState label="No risky vessels to rank yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topRiskyVessels} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} horizontal vertical={false} />
                    <XAxis type="number" domain={[0, 100]} stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={10} width={110} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="score"
                      radius={[0, 4, 4, 0]}
                      onClick={(_: unknown, index: number) => handleVesselClick(topRiskyVessels[index] || {})}
                      cursor="pointer"
                    >
                      {topRiskyVessels.map((entry) => (
                        <Cell key={entry.mmsi} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="Dual-Engine Agreement Rate" icon={GitCompare}>
              {agreementData.length === 0 ? (
                <EmptyChartState label="No reconciliation history in selected time range" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={agreementData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <YAxis domain={[60, 100]} stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="agreement" stroke="#1d9e75" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey={() => 90} stroke="#e24b4a" strokeWidth={1} strokeDasharray="5 4" dot={false} name="Threshold" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="Raw vs Reconciled Score" icon={Crosshair}>
              {rawVsReconciledData.length === 0 ? (
                <EmptyChartState label={focusMmsi ? "No reconciled score history for the selected vessel" : "Select a vessel to inspect reconciled scoring"} />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rawVsReconciledData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                    <XAxis dataKey="timestamp" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="left" domain={[0, 100]} stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: "10px", fontFamily: "'JetBrains Mono', monospace" }} />
                    <Line yAxisId="left" type="monotone" dataKey="raw_score" stroke="#ef9f27" strokeWidth={2.25} dot={false} name="Raw score" />
                    <Line yAxisId="right" type="monotone" dataKey="reconciled_score" stroke="#378add" strokeWidth={2.25} dot={false} name="Reconciled score" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>
        )}
      </div>
    </div>
  )
}
