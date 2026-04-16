import { useEffect, useMemo, type ReactNode } from "react"
import { AlertTriangle, Binary, Clock3, GitBranch, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { useMapRuntimeStore } from "@/stores/map-runtime-store"
import { useMapStore } from "@/stores/map-store"
import { selectReplayAlertById, useReplayStore } from "@/stores/replay-store"
import type { ReplayAlert, ReplayEvidenceNode } from "@/types/replay"

const PANEL_BASE_CLASSES =
  "absolute right-0 top-0 bottom-0 z-20 flex w-[420px] max-w-[94vw] flex-col border-l border-white/7 bg-[#0a0d14] text-slate-100 shadow-2xl max-md:inset-x-0 max-md:top-auto max-md:h-[72vh] max-md:w-full max-md:max-w-none max-md:rounded-t-2xl max-md:border-l-0 max-md:border-t"

function Section({
  title,
  badge,
  children,
}: {
  title: string
  badge?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-400">{title}</h3>
        {badge ? <span className="text-[10px] uppercase tracking-[0.18em] text-slate-500">{badge}</span> : null}
      </div>
      {children}
    </section>
  )
}

function formatTimestamp(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return `${date.toISOString().slice(11, 16)}Z`
}

function fitTrack(track: [number, number][]) {
  const longitudes = track.map((point) => point[0])
  const latitudes = track.map((point) => point[1])
  return {
    minLng: Math.min(...longitudes),
    maxLng: Math.max(...longitudes),
    minLat: Math.min(...latitudes),
    maxLat: Math.max(...latitudes),
  }
}

function BriefWithCitations({
  text,
  onArtifactClick,
}: {
  text: string
  onArtifactClick: (artifactId: string) => void
}) {
  const tokens = text.split(/(\[[A-Za-z0-9_-]+\])/g).filter(Boolean)

  return (
    <p className="text-[13px] leading-6 text-slate-200">
      {tokens.map((token, index) => {
        const match = token.match(/^\[([A-Za-z0-9_-]+)\]$/)
        if (!match) {
          return <span key={`${token}-${index}`}>{token}</span>
        }

        const artifactId = match[1]
        return (
          <button
            key={`${artifactId}-${index}`}
            type="button"
            onClick={() => onArtifactClick(artifactId)}
            className="mx-0.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 font-mono text-[10px] text-sky-300 transition hover:bg-sky-400/18"
          >
            [{artifactId}]
          </button>
        )
      })}
    </p>
  )
}

function ArtifactNodeCard({
  node,
  selected,
  onClick,
}: {
  node: ReplayEvidenceNode
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-xl border p-3 text-left transition",
        selected ? "border-sky-400/45 bg-sky-400/10" : "border-white/8 bg-black/20 hover:border-white/15",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">{node.type.replaceAll("_", " ")}</div>
          <div className="font-mono text-xs text-slate-300">{node.artifact_id}</div>
        </div>
        {node.source_state ? (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] uppercase tracking-[0.18em]",
              node.source_state === "validated"
                ? "bg-emerald-500/12 text-emerald-300"
                : node.source_state === "degraded"
                  ? "bg-amber-500/12 text-amber-300"
                  : "bg-slate-500/12 text-slate-300",
            )}
          >
            {node.source_state}
          </span>
        ) : null}
      </div>
      <div className="space-y-1 text-sm text-slate-200">
        <div>{node.label}</div>
        {node.details ? <div className="text-slate-400">{node.details}</div> : null}
      </div>
    </button>
  )
}

function Inspector({
  node,
  onArtifactClick,
}: {
  node: ReplayEvidenceNode | null
  onArtifactClick: (artifactId: string) => void
}) {
  if (!node) {
    return (
      <Section title="Inspector Drawer">
        <p className="text-sm text-slate-400">Select an evidence node to inspect its lineage and raw source payload.</p>
      </Section>
    )
  }

  return (
    <Section title="Inspector Drawer" badge={node.artifact_id}>
      <div className="space-y-3 text-sm text-slate-300">
        <div className="rounded-lg border border-white/6 bg-black/20 p-3">
          <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">Artifact</div>
          <div className="text-slate-100">{node.label}</div>
          {node.details ? <div className="mt-2 text-slate-400">{node.details}</div> : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {node.observed_at ? (
            <div className="rounded-lg border border-white/6 bg-black/20 p-3">
              <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Observed</div>
              <div className="mt-1 font-mono text-slate-100">{node.observed_at}</div>
            </div>
          ) : null}
          {node.ingested_at ? (
            <div className="rounded-lg border border-white/6 bg-black/20 p-3">
              <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Ingested</div>
              <div className="mt-1 font-mono text-slate-100">{node.ingested_at}</div>
            </div>
          ) : null}
        </div>

        {node.derived_from?.length ? (
          <div className="rounded-lg border border-white/6 bg-black/20 p-3">
            <div className="mb-2 text-[11px] uppercase tracking-[0.18em] text-slate-500">Derived From</div>
            <div className="flex flex-wrap gap-2">
              {node.derived_from.map((artifactId) => (
                <button
                  key={artifactId}
                  type="button"
                  onClick={() => onArtifactClick(artifactId)}
                  className="rounded-full border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 font-mono text-[10px] text-sky-300 transition hover:bg-sky-400/18"
                >
                  {artifactId}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {node.raw_payload_hash ? (
          <div className="rounded-lg border border-white/6 bg-black/20 p-3">
            <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">Raw Payload Hash</div>
            <div className="font-mono text-xs text-slate-200">{node.raw_payload_hash}</div>
          </div>
        ) : null}

        {node.raw_payload_hex ? (
          <div className="rounded-lg border border-white/6 bg-black/20 p-3">
            <div className="mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-slate-500">
              <Binary className="h-3.5 w-3.5" />
              Raw Hex Payload
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] text-slate-200">
              {node.raw_payload_hex}
            </pre>
          </div>
        ) : null}
      </div>
    </Section>
  )
}

export function ReplayControlPanel() {
  const isReplayMode = useReplayStore((state) => state.isReplayMode)
  const incident = useReplayStore((state) => state.incident)
  const currentFrame = useReplayStore((state) => state.currentFrame)
  const selectedAlertId = useReplayStore((state) => state.selectedAlertId)
  const selectedArtifactId = useReplayStore((state) => state.selectedArtifactId)
  const setSelectedAlertId = useReplayStore((state) => state.setSelectedAlertId)
  const setSelectedArtifactId = useReplayStore((state) => state.setSelectedArtifactId)
  const map = useMapRuntimeStore((state) => state.map)
  const selectVessel = useMapStore((state) => state.selectVessel)

  const activeAlert = useMemo(
    () => selectReplayAlertById(currentFrame?.active_alerts || [], selectedAlertId),
    [currentFrame?.active_alerts, selectedAlertId],
  )

  const evidenceNodes = useMemo(
    () => Object.values(activeAlert?.triage_payload.evidence_tree || {}),
    [activeAlert],
  )

  const selectedNode =
    (selectedArtifactId && activeAlert?.triage_payload.evidence_tree[selectedArtifactId]) ||
    evidenceNodes[0] ||
    null

  useEffect(() => {
    if (!selectedArtifactId && evidenceNodes[0]) {
      setSelectedArtifactId(evidenceNodes[0].artifact_id)
    }
  }, [evidenceNodes, selectedArtifactId, setSelectedArtifactId])

  const focusArtifact = (artifactId: string) => {
    if (!activeAlert) {
      return
    }

    const node = activeAlert.triage_payload.evidence_tree[artifactId]
    if (!node) {
      return
    }

    setSelectedArtifactId(artifactId)
    if (node.vessel_name === activeAlert.vesselName) {
      selectVessel(activeAlert.vesselMmsi)
    }

    if (!map) {
      return
    }

    if (node.track && node.track.length > 1) {
      const bounds = fitTrack(node.track)
      map.fitBounds(
        [
          [bounds.minLng, bounds.minLat],
          [bounds.maxLng, bounds.maxLat],
        ],
        { padding: 120, duration: 900 },
      )
      return
    }

    if (node.coordinates) {
      map.flyTo({
        center: node.coordinates,
        zoom: Math.max(map.getZoom(), 8),
        duration: 900,
      })
    }
  }

  if (!isReplayMode || !incident || !currentFrame) {
    return null
  }

  return (
    <aside className={PANEL_BASE_CLASSES}>
      <div className="flex h-12 items-center justify-between bg-[#123047] px-4 text-[13px] font-medium uppercase tracking-[0.18em] text-white">
        <span>● Replay / Operator Control Plane</span>
        <span className="font-mono text-[10px] text-sky-200">{formatTimestamp(currentFrame.timestamp)}</span>
      </div>

      <div className="border-b border-white/7 px-5 py-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-300" />
              <h2 className="text-[18px] font-medium leading-tight text-slate-50">{incident.metadata.title}</h2>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              INCIDENT {incident.metadata.incident_id} <span className="mx-1">/</span> CUT-OFF {currentFrame.ingested_cutoff}
            </div>
          </div>
          <div className="rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-sky-300">
            ingested_at replay
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5">
        <div className="space-y-4">
          <Section title="Replay Doctrine">
            <p className="text-[13px] leading-6 text-slate-300">{incident.metadata.description}</p>
            <div className="mt-3 rounded-lg border border-white/6 bg-black/20 p-3 font-mono text-[11px] text-slate-300">
              {incident.metadata.replay_query}
            </div>
          </Section>

          <Section title="Alert Log" badge={`${currentFrame.active_alerts.length} active`}>
            <div className="space-y-3">
              {currentFrame.log.map((entry) => (
                <div
                  key={entry.id}
                  className={cn(
                    "rounded-lg border p-3 text-sm",
                    entry.level === "critical"
                      ? "border-red-500/30 bg-red-500/10 text-red-100"
                      : entry.level === "warning"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-100"
                        : "border-emerald-500/20 bg-emerald-500/8 text-emerald-100",
                  )}
                >
                  <div>{entry.message}</div>
                  {entry.artifact_ids?.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {entry.artifact_ids.map((artifactId) => (
                        <button
                          key={artifactId}
                          type="button"
                          onClick={() => focusArtifact(artifactId)}
                          className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[10px]"
                        >
                          {artifactId}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </Section>

          {currentFrame.data_gaps.length > 0 ? (
            <Section title="Data Gaps" badge={`${currentFrame.data_gaps.length} degraded`}>
              <div className="space-y-3">
                {currentFrame.data_gaps.map((gap) => (
                  <div key={gap.id} className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-300" />
                      <span>{gap.label}</span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-amber-200/80">
                      {gap.source_state} at {gap.coordinates[1].toFixed(3)}, {gap.coordinates[0].toFixed(3)}
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          ) : null}

          {currentFrame.active_alerts.length > 0 ? (
            <Section title="Chain Of Reasoning" badge={`${currentFrame.active_alerts.length} alert payloads`}>
              <div className="mb-3 flex flex-wrap gap-2">
                {currentFrame.active_alerts.map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => setSelectedAlertId(alert.id)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.18em] transition",
                      activeAlert?.id === alert.id
                        ? "border-sky-400/35 bg-sky-400/12 text-sky-300"
                        : "border-white/10 bg-white/5 text-slate-400 hover:text-white",
                    )}
                  >
                    {alert.category.replaceAll("_", " ")}
                  </button>
                ))}
              </div>

              {activeAlert ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-white/6 bg-black/20 p-3">
                      <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">Alert</div>
                      <div className="font-mono text-xs text-slate-100">{activeAlert.triage_payload.alert_id}</div>
                      <div className="mt-2 text-sm text-slate-300">{activeAlert.message}</div>
                    </div>
                    <div className="rounded-lg border border-white/6 bg-black/20 p-3">
                      <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">Deterministic Finding</div>
                      <div className="text-sm text-slate-100">{activeAlert.triage_payload.deterministic_finding.type}</div>
                      <div className="mt-2 font-mono text-[11px] text-slate-400">
                        {activeAlert.triage_payload.deterministic_finding.rule_triggered}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <Clock3 className="h-3.5 w-3.5" />
                        {activeAlert.triage_payload.deterministic_finding.timestamp}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/6 bg-black/20 p-3">
                    <div className="mb-2 text-[11px] uppercase tracking-[0.18em] text-slate-500">Briefing Panel</div>
                    <BriefWithCitations text={activeAlert.triage_payload.intel_brief} onArtifactClick={focusArtifact} />
                  </div>

                  <div className="grid gap-3">
                    {evidenceNodes.map((node) => (
                      <ArtifactNodeCard
                        key={node.artifact_id}
                        node={node}
                        selected={selectedNode?.artifact_id === node.artifact_id}
                        onClick={() => focusArtifact(node.artifact_id)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </Section>
          ) : null}

          <Inspector node={selectedNode} onArtifactClick={focusArtifact} />

          {activeAlert ? (
            <Section title="Triage Payload Snapshot" badge={activeAlert.triage_payload.status}>
              <div className="grid grid-cols-2 gap-3 text-sm text-slate-300">
                <div className="rounded-lg border border-white/6 bg-black/20 p-3">
                  <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">Priority</div>
                  <div className="font-mono text-slate-100">{activeAlert.triage_payload.priority}</div>
                </div>
                <div className="rounded-lg border border-white/6 bg-black/20 p-3">
                  <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">Evidence Nodes</div>
                  <div className="font-mono text-slate-100">{evidenceNodes.length}</div>
                </div>
              </div>
            </Section>
          ) : null}
        </div>
      </div>

      {incident.duration > 0 && (
        <div className="border-t border-white/7 bg-[#050912] px-5 py-3">
          <div className="mb-2 flex items-center justify-between text-[10px] font-medium tracking-[0.18em] text-slate-500">
            <span>T-MINUS 00:00:00</span>
            <span>TEMPORAL SCRUBBER</span>
          </div>
          <input
            type="range"
            min={0}
            max={incident.duration}
            value={currentFrame.t}
            onChange={(e) => useReplayStore.getState().seek(Number(e.target.value))}
            className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer hover:bg-white/20 accent-sky-400"
          />
        </div>
      )}
    </aside>
  )
}
