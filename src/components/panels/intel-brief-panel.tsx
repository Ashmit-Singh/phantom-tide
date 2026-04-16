import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  ExternalLink,
  FileWarning,
  ShieldCheck,
  Target,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { useIntelBrief } from "@/api/hooks"
import { useVesselRouteQuery } from "@/hooks/use-vessel-route-query"
import { cn, formatCoordinate, timeAgo } from "@/lib/utils"
import { useAlertStore } from "@/stores/alert-store"
import { useMapStore } from "@/stores/map-store"
import { useIntelligenceStore } from "@/stores/intelligence-store"
import { selectBriefHistoryForVessel, useIntelBriefStore } from "@/stores/intel-brief-store"
import { selectVessel, useVesselStore } from "@/stores/vessel-store"
import { useReplayStore } from "@/stores/replay-store"
import { isOperationalTenant } from "@/config/runtime"
import type { RiskFactors } from "@/types/intelligence"
import type { IntelBrief, IntelBriefArtifact, IntelBriefLine, Vessel } from "@/types/vessel"

type BriefTab = "brief" | "history"

const THREAT_BANNER_CLASSES = {
  CRITICAL: "bg-[#A32D2D] text-white animate-[threat-blink_1.5s_ease-in-out_infinite]",
  HIGH: "bg-[#854F0B] text-white",
  MEDIUM: "bg-[#185FA5] text-white",
  LOW: "bg-[#3B6D11] text-white",
} as const

const PANEL_BASE_CLASSES =
  "intel-brief-panel absolute right-0 top-0 bottom-0 z-20 flex w-[420px] max-w-[94vw] flex-col border-l border-white/7 bg-[#0a0d14] text-slate-100 shadow-2xl transition-transform duration-[280ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform max-md:inset-x-0 max-md:top-auto max-md:h-[72vh] max-md:w-full max-md:max-w-none max-md:rounded-t-2xl max-md:border-l-0 max-md:border-t print:static print:w-full print:max-w-none print:border-0 print:bg-white print:text-black print:shadow-none"

const FACTOR_LABELS: Record<keyof RiskFactors, string> = {
  ais_gap: "AIS Signal Loss",
  sanctions: "Sanctions Input",
  route_deviation: "Route Deviation",
  loitering: "Loitering",
  dark_history: "Dark History",
  speed_anomaly: "Speed Anomaly",
  zone_risk: "Zone Proximity",
}

function SectionCard({
  title,
  badge,
  children,
}: {
  title: string
  badge?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-white/8 bg-white/[0.03] p-4 print:border-slate-300 print:bg-white">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-400 print:text-slate-700">{title}</h3>
        {badge}
      </div>
      {children}
    </section>
  )
}

function BriefSkeleton() {
  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-5">
      <div className="h-24 animate-pulse rounded-xl bg-white/[0.05]" />
      <div className="h-36 animate-pulse rounded-xl bg-white/[0.05]" />
      <div className="h-52 animate-pulse rounded-xl bg-white/[0.05]" />
    </div>
  )
}

function HistoryTimeline({
  briefs,
  currentBrief,
}: {
  briefs: IntelBrief[]
  currentBrief: IntelBrief | null
}) {
  if (briefs.length === 0) {
    return <p className="text-sm text-slate-400">No prior grounded summaries logged for this vessel.</p>
  }

  return (
    <div className="space-y-3">
      {[...briefs].reverse().map((brief) => (
        <article
          key={brief.id}
          className={cn(
            "rounded-xl border border-white/8 bg-white/[0.03] p-3",
            currentBrief?.id === brief.id && "border-[#378ADD]/50 bg-[#378ADD]/10",
          )}
        >
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-mono text-slate-400">{new Date(brief.generated_at).toLocaleString()}</span>
            <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-slate-300">
              {brief.status}
            </span>
          </div>
          <p className="text-sm text-slate-200">
            {brief.bluf?.text || brief.summary_text}
          </p>
        </article>
      ))}
    </div>
  )
}

function ArtifactTag({
  artifactId,
  onClick,
}: {
  artifactId: string
  onClick: (artifactId: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onClick(artifactId)}
      className="rounded-full border border-[#378ADD]/25 bg-[#378ADD]/10 px-2 py-0.5 text-[10px] font-mono text-[#9FCCF5] transition hover:bg-[#378ADD]/16"
    >
      [{artifactId}]
    </button>
  )
}

function LineWithCitations({
  line,
  onArtifactClick,
}: {
  line: IntelBriefLine
  onArtifactClick: (artifactId: string) => void
}) {
  return (
    <div className="space-y-2">
      <p className="text-[13px] leading-6 text-slate-200 print:text-slate-700">{line.text}</p>
      <div className="flex flex-wrap gap-2">
        {line.artifact_ids.map((artifactId) => (
          <ArtifactTag key={`${line.text}-${artifactId}`} artifactId={artifactId} onClick={onArtifactClick} />
        ))}
      </div>
    </div>
  )
}

function EvidenceArtifactCard({
  artifact,
  focused,
  authoritativeEnvelopeVerified,
  isPostCutoff,
}: {
  artifact: IntelBriefArtifact
  focused: boolean
  authoritativeEnvelopeVerified?: boolean
  isPostCutoff?: boolean
}) {
  const handleCopySha = () => {
    if (artifact.sha256_hex) {
      navigator.clipboard.writeText(artifact.sha256_hex)
      toast.success("SHA-256 hash copied to clipboard")
    }
  }

  const handleViewRawBlob = () => {
    if (!artifact.artifact_id) return
    const apiBase = import.meta.env.VITE_API_BASE || ""
    const token = import.meta.env.VITE_AUTH_TOKEN || ""
    window.open(
      `${apiBase}/api/v2/raw-blob/${artifact.artifact_id}?token=${token}`,
      "_blank",
      "noopener,noreferrer",
    )
  }

  return (
    <article
      id={`artifact-${artifact.artifact_id}`}
      className={cn(
        "rounded-xl border border-white/8 bg-black/20 p-3 transition relative",
        focused && "border-[#378ADD]/45 bg-[#378ADD]/10",
        isPostCutoff && "opacity-60 blur-[1px] select-none grayscale",
      )}
    >
      {isPostCutoff ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/40 text-sm font-medium tracking-widest text-slate-300">
           <ShieldCheck className="mr-2 h-4 w-4" /> POST-CUTOFF
        </div>
      ) : null}
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">{artifact.type.replaceAll("_", " ")}</div>
          <div className="font-mono text-xs text-slate-300">{artifact.artifact_id}</div>
        </div>
        <div className="flex items-center gap-2">
          {typeof authoritativeEnvelopeVerified === "boolean" ? (
            authoritativeEnvelopeVerified ? (
              <span title="JWT envelope verified" className="flex items-center gap-1 rounded-full border border-[#1D9E75]/35 bg-[#1D9E75]/10 px-2 py-0.5 text-[10px] text-[#8FE3C5]">
                <ShieldCheck className="h-3 w-3" /> Signed
              </span>
            ) : (
              <span title="JWT envelope unverified" className="flex items-center gap-1 rounded-full border border-[#A32D2D]/35 bg-[#A32D2D]/10 px-2 py-0.5 text-[10px] text-[#F87171]">
                <AlertTriangle className="h-3 w-3" /> Unverified
              </span>
            )
          ) : null}
          {artifact.degraded ? (
            <span className="rounded-full border border-[#EF9F27]/35 bg-[#EF9F27]/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#F7C561]">
              Degraded
            </span>
          ) : null}
        </div>
      </div>
      <div className="space-y-2 text-sm text-slate-200">
        {artifact.sha256_hex ? (
          <div className="flex items-center gap-2">
            <span>SHA-256: {artifact.sha256_hex.slice(0, 16)}…</span>
            <button
              type="button"
              onClick={handleCopySha}
              className="rounded border border-white/10 p-1 text-slate-400 transition hover:bg-white/8 hover:text-white"
              title="Copy full SHA-256 hash"
            >
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>
        ) : null}
        {artifact.ingest_ts ? <div>Ingested: {new Date(artifact.ingest_ts).toLocaleString()}</div> : null}
        {artifact.source_feed ? <div>Source feed: {artifact.source_feed}</div> : null}
        {artifact.vessel_name ? <div>Vessel: {artifact.vessel_name}</div> : null}
        {artifact.mmsi ? <div>MMSI: {artifact.mmsi}</div> : null}
        {artifact.rule_name ? <div>Rule: {artifact.rule_name}</div> : null}
        {artifact.behavior ? <div>{artifact.behavior}</div> : null}
        {artifact.details ? <div>{artifact.details}</div> : null}
        {artifact.observed_at ? (
          <div className="text-xs text-slate-500">Observed {new Date(artifact.observed_at).toLocaleString()}</div>
        ) : null}
      </div>
      {artifact.artifact_id && isOperationalTenant ? (
        <button
          type="button"
          onClick={handleViewRawBlob}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
        >
          <ExternalLink className="h-3 w-3" />
          View Raw Blob
        </button>
      ) : null}
    </article>
  )
}

function DeterministicTelemetry({
  vessel,
  routeStatusLabel,
  liveFactors,
  riskTimelineSize,
}: {
  vessel: Vessel
  routeStatusLabel: string
  liveFactors?: RiskFactors
  riskTimelineSize: number
}) {
  const rankedFactors = liveFactors
    ? (Object.entries(liveFactors) as Array<[keyof RiskFactors, number]>)
        .sort((left, right) => right[1] - left[1])
        .slice(0, 3)
    : []

  return (
    <SectionCard
      title="Deterministic Telemetry"
      badge={<span className="rounded-full bg-[#1D9E75]/12 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#8FE3C5]">Not AI Generated</span>}
    >
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border border-white/6 bg-black/20 p-3 print:border-slate-200 print:bg-slate-50">
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Last position</div>
          <div className="mt-1 text-slate-100 print:text-slate-900">
            {formatCoordinate(vessel.position[1], true)}
            <br />
            {formatCoordinate(vessel.position[0], false)}
          </div>
        </div>
        <div className="rounded-lg border border-white/6 bg-black/20 p-3 print:border-slate-200 print:bg-slate-50">
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Heading / Speed</div>
          <div className="mt-1 font-mono text-slate-100 print:text-slate-900">
            {vessel.heading.toFixed(0)}° / {vessel.speed.toFixed(1)} kts
          </div>
        </div>
        <div className="rounded-lg border border-white/6 bg-black/20 p-3 print:border-slate-200 print:bg-slate-50">
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">AIS state</div>
          <div className="mt-1 uppercase text-slate-100 print:text-slate-900">{vessel.aisStatus}</div>
        </div>
        <div className="rounded-lg border border-white/6 bg-black/20 p-3 print:border-slate-200 print:bg-slate-50">
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Alert threshold score</div>
          <div className="mt-1 font-mono text-slate-100 print:text-slate-900">{vessel.anomalyScore.toFixed(0)}/100</div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 text-sm text-slate-300 print:text-slate-700">
        <div>Route status: {routeStatusLabel}</div>
        <div>Track history points: {vessel.history.length}</div>
        <div>Risk timeline samples: {riskTimelineSize}</div>
        {rankedFactors.length > 0 ? (
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Top deterministic drivers</div>
            {rankedFactors.map(([key, value]) => (
              <div key={key} className="flex items-center justify-between rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2">
                <span>{FACTOR_LABELS[key]}</span>
                <span className="font-mono text-slate-100 print:text-slate-900">{value.toFixed(2)}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </SectionCard>
  )
}

function BriefDocument({
  brief,
  briefHistory,
  vessel,
  activeTab,
  onTabChange,
  onClose,
  onPrint,
  onOpenFullscreen,
  onFlagForReview,
  isFlagSubmitting,
  routeStatusLabel,
  liveFactors,
  riskTimelineSize,
  cutoffTs,
  isFullscreen,
}: {
  brief: IntelBrief
  briefHistory: IntelBrief[]
  vessel: Vessel
  activeTab: BriefTab
  onTabChange: (tab: BriefTab) => void
  onClose: () => void
  onPrint: () => void
  onOpenFullscreen: () => void
  onFlagForReview: () => void
  isFlagSubmitting: boolean
  routeStatusLabel: string
  liveFactors?: RiskFactors
  riskTimelineSize: number
  cutoffTs?: string
  isFullscreen?: boolean
}) {
  const [focusedArtifactId, setFocusedArtifactId] = useState<string | null>(null)

  const handleArtifactClick = (artifactId: string) => {
    setFocusedArtifactId(artifactId)
    document.getElementById(`artifact-${artifactId}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }

  return (
    <>
      <div className={cn("flex h-12 items-center justify-between px-4 text-[13px] font-medium uppercase tracking-[0.18em] print:px-0", THREAT_BANNER_CLASSES[brief.severity])}>
        <span>● {brief.severity} / {brief.status}</span>
        <button className="rounded-full p-1 text-white/80 transition hover:bg-white/10 hover:text-white print:hidden" onClick={onClose} aria-label="Close brief panel">
          <X className="h-4 w-4" />
        </button>
      </div>

      {brief.finding_type === "SANCTIONS_MATCH" && (
        <div className="flex w-full items-center justify-center bg-[#A32D2D] py-2 text-center text-[13px] font-bold tracking-[0.3em] text-white shadow-[inset_0_0_12px_rgba(0,0,0,0.5)]">
          AUTHORITY OVERRIDE
        </div>
      )}

      <div className="border-b border-white/7 px-5 py-4 print:border-slate-300 print:px-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#8FE3C5]" />
              <h2 className="text-[18px] font-medium leading-tight text-slate-50 print:text-slate-900">{brief.vessel_name}</h2>
            </div>
            <div className="text-[11px] font-mono text-slate-500 print:text-slate-600">
              MMSI {brief.mmsi} <span className="mx-1">/</span> ALERT {brief.alert_id}
            </div>
            <div className="mt-2 text-[11px] uppercase tracking-[0.18em] text-slate-400 print:text-slate-600">{brief.finding_type.replaceAll("_", " ")}</div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              className={cn(
                "rounded-full px-3 py-1 text-[11px] font-medium transition",
                activeTab === "brief" ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white",
              )}
              onClick={() => onTabChange("brief")}
            >
              Brief
            </button>
            <button
              className={cn(
                "rounded-full px-3 py-1 text-[11px] font-medium transition",
                activeTab === "history" ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white",
              )}
              onClick={() => onTabChange("history")}
            >
              History ({briefHistory.length})
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 print:px-0 print:py-4">
        {activeTab === "history" ? (
          <HistoryTimeline briefs={briefHistory} currentBrief={brief} />
        ) : (
          <div className="space-y-4">
            <SectionCard
              title="Grounded Summary"
              badge={
                brief.grounded ? (
                  <span className="rounded-full bg-[#1D9E75]/12 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#8FE3C5]">Verifier Passed</span>
                ) : (
                  <span className="rounded-full bg-[#EF9F27]/12 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#F7C561]">Limited Output</span>
                )
              }
            >
              {brief.bluf ? (
                <LineWithCitations line={brief.bluf} onArtifactClick={handleArtifactClick} />
              ) : (
                <p className="text-[13px] leading-6 text-slate-300 print:text-slate-700">{brief.summary_text}</p>
              )}
              <div className="mt-3 text-[11px] text-slate-500 print:text-slate-600">
                Generated {timeAgo(new Date(brief.generated_at).getTime())}
              </div>
              {isOperationalTenant ? (
                <div className="mt-2 text-[11px] text-slate-500 print:text-slate-600">
                  Envelope verification: {brief.authoritativeEnvelopeVerified ? "valid" : "unverified"}
                </div>
              ) : null}
            </SectionCard>

            <SectionCard title="Key Evidence" badge={<span className="text-[11px] text-slate-500">{brief.key_evidence.length} cited lines</span>}>
              <div className="space-y-4">
                {brief.key_evidence.map((line, index) => (
                  <div key={`${line.text}-${index}`} className="rounded-lg border border-white/6 bg-black/20 p-3 print:border-slate-200 print:bg-slate-50">
                    <LineWithCitations line={line} onArtifactClick={handleArtifactClick} />
                  </div>
                ))}
              </div>
            </SectionCard>

            {brief.missing_data_warnings.length > 0 ? (
              <SectionCard title="Missing / Degraded Data Warnings" badge={<FileWarning className="h-4 w-4 text-[#F7C561]" />}>
                <div className="space-y-4">
                  {brief.missing_data_warnings.map((line, index) => (
                    <div key={`${line.text}-${index}`} className="rounded-lg border border-[#EF9F27]/30 bg-[#EF9F27]/10 p-3">
                      <LineWithCitations line={line} onArtifactClick={handleArtifactClick} />
                    </div>
                  ))}
                </div>
              </SectionCard>
            ) : null}

            <DeterministicTelemetry
              vessel={vessel}
              routeStatusLabel={routeStatusLabel}
              liveFactors={liveFactors}
              riskTimelineSize={riskTimelineSize}
            />

            <SectionCard title="Supporting Artifacts" badge={<span className="text-[11px] text-slate-500">{brief.evidence_package.evidence.length} artifacts</span>}>
              <div className="space-y-3">
                {brief.evidence_package.evidence.map((artifact) => {
                  const isPostCutoff = cutoffTs && artifact.ingest_ts ? Date.parse(artifact.ingest_ts) > Date.parse(cutoffTs) : false
                  return (
                    <EvidenceArtifactCard
                      key={artifact.artifact_id}
                      artifact={artifact}
                      focused={artifact.artifact_id === focusedArtifactId}
                      authoritativeEnvelopeVerified={brief.authoritativeEnvelopeVerified}
                      isPostCutoff={isPostCutoff}
                    />
                  )
                })}
              </div>
            </SectionCard>

            {brief.verifier_notes.length > 0 ? (
              <SectionCard title="Verifier Notes" badge={<AlertTriangle className="h-4 w-4 text-[#F7C561]" />}>
                <div className="space-y-2 text-sm text-slate-300 print:text-slate-700">
                  {brief.verifier_notes.map((note) => (
                    <div key={note} className="rounded-lg border border-white/6 bg-black/20 px-3 py-2">
                      {note}
                    </div>
                  ))}
                </div>
              </SectionCard>
            ) : null}
          </div>
        )}
      </div>

      <div className="intel-brief-actions flex items-center justify-between gap-2 border-t border-white/7 px-4 py-3 print:hidden">
        <button className="rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white" onClick={onPrint}>
          Export / Print
        </button>
        <div className="flex items-center gap-2">
          <button className="rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white" onClick={onOpenFullscreen}>
            <ExternalLink className="mr-2 inline h-4 w-4" />
            {isFullscreen ? "Exit full screen" : "Open in full screen"}
          </button>
          <button
            className="rounded-lg bg-[#EF9F27]/15 px-3 py-2 text-sm font-medium text-[#F7C561] transition hover:bg-[#EF9F27]/20 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={onFlagForReview}
            disabled={isFlagSubmitting}
          >
            <Target className="mr-2 inline h-4 w-4" />
            {isFlagSubmitting ? "Flagging..." : "Flag for review"}
          </button>
        </div>
      </div>
    </>
  )
}

export function IntelBriefPanel() {
  const selectedVesselMmsi = useMapStore((state) => state.selectedVesselMmsi)
  const clearSelection = useMapStore((state) => state.clearSelection)
  const selectedVessel = useVesselStore(selectVessel(selectedVesselMmsi || ""))
  const alerts = useAlertStore((state) => state.alerts)
  const briefHistory = useIntelBriefStore(selectBriefHistoryForVessel(selectedVesselMmsi))
  const loadingMmsi = useIntelBriefStore((state) => state.loadingMmsi)
  const addBrief = useIntelBriefStore((state) => state.addBrief)
  const setLoadingMmsi = useIntelBriefStore((state) => state.setLoadingMmsi)
  const [activeTab, setActiveTab] = useState<BriefTab>("brief")
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isFlagSubmitting, setIsFlagSubmitting] = useState(false)
  const requestKeyRef = useRef<string | null>(null)
  const selectedAlert = useMemo(
    () => (selectedVesselMmsi ? alerts.find((alert) => alert.vesselMmsi === selectedVesselMmsi) || null : null),
    [alerts, selectedVesselMmsi],
  )
  const liveRisk = useIntelligenceStore((state) => (selectedVesselMmsi ? state.riskByMmsi[selectedVesselMmsi] : undefined))
  const liveAnomalies = useIntelligenceStore((state) => (selectedVesselMmsi ? state.anomaliesByMmsi[selectedVesselMmsi] : undefined)) || []
  const livePrediction = useIntelligenceStore((state) => (selectedVesselMmsi ? state.predictionsByMmsi[selectedVesselMmsi] : undefined))
  const timelinePoints = useIntelligenceStore((state) => (selectedVesselMmsi ? state.timelineByMmsi[selectedVesselMmsi] : undefined)) || []
  const routeQuery = useVesselRouteQuery(selectedVesselMmsi, !!selectedVesselMmsi)
  const isReplayMode = useReplayStore((state) => state.isReplayMode)
  const currentFrame = useReplayStore((state) => state.currentFrame)
  const cutoffTs = isReplayMode ? currentFrame?.ingested_cutoff : undefined

  const intelBriefQuery = useIntelBrief(
    selectedVessel ?? null,
    selectedAlert,
    !!selectedVesselMmsi && !!selectedVessel && selectedVessel.anomalyScore > 65,
  )

  const currentBrief = briefHistory.at(-1) || null
  const isLoading = (!!selectedVesselMmsi && loadingMmsi === selectedVesselMmsi) || intelBriefQuery.isFetching

  useEffect(() => {
    if (!selectedVesselMmsi) {
      setActiveTab("brief")
    }
  }, [selectedVesselMmsi])

  useEffect(() => {
    if (!selectedVesselMmsi || !selectedVessel || selectedVessel.anomalyScore <= 65) {
      return
    }

    const requestKey = [
      selectedVessel.mmsi,
      selectedAlert?.id || "no-alert",
      selectedVessel.threatLevel,
      selectedVessel.aisStatus,
      Math.round(selectedVessel.anomalyScore),
      selectedVessel.lastSeen,
    ].join(":")

    if (requestKeyRef.current === requestKey) {
      return
    }

    requestKeyRef.current = requestKey
    setLoadingMmsi(selectedVessel.mmsi)
  }, [selectedAlert?.id, selectedVessel, selectedVesselMmsi, setLoadingMmsi])

  useEffect(() => {
    if (intelBriefQuery.data) {
      addBrief(intelBriefQuery.data)
      setLoadingMmsi(null)
    }
  }, [addBrief, intelBriefQuery.data, setLoadingMmsi])

  useEffect(() => {
    if (intelBriefQuery.isError) {
      setLoadingMmsi(null)
    }
  }, [intelBriefQuery.isError, setLoadingMmsi])

  useEffect(() => {
    const cleanupPrintClass = () => document.body.classList.remove("printing-brief")
    window.addEventListener("afterprint", cleanupPrintClass)
    return () => {
      window.removeEventListener("afterprint", cleanupPrintClass)
      cleanupPrintClass()
    }
  }, [])

  const handlePrint = () => {
    document.body.classList.add("printing-brief")
    window.setTimeout(() => {
      window.print()
    }, 200)
  }

  const handleFlagForReview = async () => {
    if (!currentBrief || isFlagSubmitting) {
      return
    }

    const analystNote = window.prompt(`Flag ${currentBrief.vessel_name} for review. Add an analyst note:`)
    if (!analystNote) {
      return
    }

    setIsFlagSubmitting(true)

    try {
      await fetch(`${import.meta.env.VITE_API_BASE}/api/v2/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_AUTH_TOKEN || ""}`,
        },
        body: JSON.stringify({
          artifact_id: currentBrief.evidence_package.evidence[0]?.artifact_id || "",
          alert_id: currentBrief.alert_id,
          outcome_label: "ESCALATED",
          notes: analystNote,
        }),
      })
      toast.success("Grounded summary flagged for review.")
    } catch (error) {
      toast.error("Failed to flag summary for review.")
      console.error("Failed to flag grounded summary for review.", error)
    } finally {
      setIsFlagSubmitting(false)
    }
  }

  const routeStatusLabel = !selectedVesselMmsi
    ? "No vessel selected"
    : routeQuery.isLoading
      ? "Loading route history"
      : routeQuery.isError
        ? "Route history unavailable"
        : routeQuery.data && routeQuery.data.length >= 2
          ? `${routeQuery.data.length} waypoints loaded`
          : "No route history available"

  const renderBody = () => {
    if (!selectedVessel) {
      return (
        <div className="flex flex-1 items-center justify-center px-8 text-center text-sm text-slate-400">
          Select a vessel to open its grounded intelligence brief.
        </div>
      )
    }

    if (isLoading) {
      return <BriefSkeleton />
    }

    if (!currentBrief) {
      return (
        <div className="flex flex-1 items-center justify-center px-8 text-center text-sm text-slate-400">
          This vessel has not crossed the auto-brief threshold yet. Grounded summarization arms at anomaly scores above 65%.
        </div>
      )
    }

    return (
      <BriefDocument
        brief={currentBrief}
        briefHistory={briefHistory}
        vessel={selectedVessel}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onClose={() => clearSelection()}
        onPrint={handlePrint}
        onOpenFullscreen={() => setIsFullscreen(true)}
        onFlagForReview={handleFlagForReview}
        isFlagSubmitting={isFlagSubmitting}
        routeStatusLabel={routeStatusLabel}
        liveFactors={liveRisk?.factors}
        riskTimelineSize={timelinePoints.length}
        cutoffTs={cutoffTs}
      />
    )
  }

  return (
    <>
      <aside
        className={cn(
          PANEL_BASE_CLASSES,
          selectedVesselMmsi ? "translate-x-0" : "pointer-events-none translate-x-full",
        )}
      >
        {renderBody()}
      </aside>

      {isFullscreen && selectedVessel && currentBrief ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 print:hidden">
          <div className="relative h-[92vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#0a0d14] shadow-2xl">
            <button
              className="absolute right-4 top-4 z-10 rounded-full bg-white/8 p-2 text-slate-200 transition hover:bg-white/12"
              onClick={() => setIsFullscreen(false)}
              aria-label="Close full-screen brief"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="h-full overflow-y-auto">
              <div className="mx-auto max-w-3xl">
                <BriefDocument
                  brief={currentBrief}
                  briefHistory={briefHistory}
                  vessel={selectedVessel}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  onClose={() => setIsFullscreen(false)}
                  onPrint={handlePrint}
                  onOpenFullscreen={() => setIsFullscreen(false)}
                  onFlagForReview={handleFlagForReview}
                  isFlagSubmitting={isFlagSubmitting}
                  routeStatusLabel={routeStatusLabel}
                  liveFactors={liveRisk?.factors}
                  riskTimelineSize={timelinePoints.length}
                  cutoffTs={cutoffTs}
                  isFullscreen
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
