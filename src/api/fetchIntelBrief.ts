import * as Sentry from "@sentry/react"
import type { Alert } from "@/types/alerts"
import type { IntelBrief } from "@/types/vessel"
import type { Vessel } from "@/types/vessel"
import { ApiError } from "@/api/errors"
import { verifySignedEnvelope } from "@/api/verify-envelope"

export async function fetchIntelBrief(
  vessel: Vessel,
  alert: Alert | null,
): Promise<IntelBrief> {
  if (!alert?.id) {
    throw new ApiError(409, "Authoritative alert id is required before a brief can be fetched.")
  }

  Sentry.addBreadcrumb({
    category: "intel-brief",
    level: "info",
    message: "Fetching intel brief",
    data: { mmsi: vessel.mmsi, alertId: alert?.id || null },
  })

  const res = await fetch(`${import.meta.env.VITE_API_BASE}/api/v2/brief/${alert.id}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${import.meta.env.VITE_AUTH_TOKEN || ""}`,
    },
    signal: AbortSignal.timeout(30_000),
  })

  if (!res.ok) {
    throw new ApiError(res.status, await res.text())
  }

  const payload = (await res.json()) as {
    alert: {
      id: string
      category: string
      severity: IntelBrief["severity"]
      message: string
      status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED"
    }
    artifacts: Array<{
      artifact_id: string
      sha256_hex: string
      ingest_ts: string
      source_feed: string
      tenant_id: string
      parsed_fields: Record<string, unknown>
    }>
    authoritative_envelope: {
      token: string
    }
    narrative: {
      summary_text: string
      generated_at: string
      model_id: string
      artifact_ids_cited: string[]
      confidence_label: "LOW" | "MEDIUM" | "HIGH"
      citation_warnings?: string[]
    }
  }

  const publicKeyPem = import.meta.env.VITE_AUTH_PUBLIC_KEY as string | undefined
  const authoritativeEnvelopeVerified = publicKeyPem
    ? await verifySignedEnvelope(payload.authoritative_envelope.token, publicKeyPem)
    : false

  return {
    id: payload.alert.id,
    alert_id: payload.alert.id,
    vessel_name: vessel.name,
    mmsi: vessel.mmsi,
    finding_type: payload.alert.category,
    severity: payload.alert.severity,
    status: payload.alert.status === "OPEN" ? "VERIFIED" : "INSUFFICIENT_EVIDENCE",
    grounded: authoritativeEnvelopeVerified,
    summary_text: payload.narrative.summary_text,
    bluf: {
      text: payload.narrative.summary_text,
      artifact_ids: payload.narrative.artifact_ids_cited,
    },
    key_evidence: payload.artifacts.map((artifact) => ({
      text: `${artifact.source_feed} @ ${artifact.ingest_ts}`,
      artifact_ids: [artifact.artifact_id],
    })),
    missing_data_warnings:
      payload.narrative.citation_warnings?.map((warning) => ({
        text: warning,
        artifact_ids: payload.narrative.artifact_ids_cited,
      })) || [],
    evidence_package: {
      case_context: {
        alert_id: payload.alert.id,
        finding_type: payload.alert.category,
        severity: payload.alert.severity,
      },
      evidence: payload.artifacts.map((artifact) => ({
        artifact_id: artifact.artifact_id,
        type: "artifact",
        sha256_hex: artifact.sha256_hex,
        ingest_ts: artifact.ingest_ts,
        source_feed: artifact.source_feed,
        tenant_id: artifact.tenant_id,
        parsed_fields: artifact.parsed_fields,
      })),
    },
    citations: payload.narrative.artifact_ids_cited.map((artifactId, index) => ({
      artifact_id: artifactId,
      span_start: index,
      span_end: index + artifactId.length,
    })),
    generated_at: payload.narrative.generated_at,
    verifier_notes: payload.narrative.citation_warnings || [],
    authoritativeEnvelopeVerified,
    citation_warnings: payload.narrative.citation_warnings || [],
  }
}
