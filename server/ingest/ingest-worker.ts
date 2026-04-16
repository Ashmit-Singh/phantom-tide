import { randomUUID } from "node:crypto"
import type { AppConfig } from "../config.ts"
import { clusterIdForPoint, haversineKm } from "../db/grid.ts"
import { sha256Hex } from "../db/hash.ts"
import type {
  AlertRow,
  ArtifactRow,
  FindingRow,
  IngestPayload,
  IngestVesselPayload,
  RouteContext,
  VesselStateRow,
} from "../types.ts"
import { SupabaseStore } from "../db/store.ts"

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object"
}

export function validateIngestPayload(payload: unknown): payload is IngestPayload {
  if (!isObject(payload)) return false
  if (typeof payload.tenant_id !== "string" || typeof payload.source_feed !== "string") return false
  if (!Array.isArray(payload.vessels) || payload.vessels.length === 0) return false
  return payload.vessels.every((entry) => {
    if (!isObject(entry)) return false
    return (
      typeof entry.mmsi === "string" &&
      typeof entry.name === "string" &&
      typeof entry.lat === "number" &&
      typeof entry.lon === "number" &&
      typeof entry.heading === "number" &&
      typeof entry.speed === "number" &&
      typeof entry.ais_status === "string" &&
      typeof entry.event_time === "string"
    )
  })
}

function severityFromStatus(status: string): AlertRow["severity"] {
  if (status === "spoofed") return "CRITICAL"
  if (status === "dark") return "HIGH"
  return "MEDIUM"
}

function createDeterministicFinding(tenantId: string, artifactId: string, vessel: IngestVesselPayload, findingType: string, severity: FindingRow["severity"], details: Record<string, unknown>): FindingRow {
  return {
    id: randomUUID(),
    tenant_id: tenantId,
    artifact_id: artifactId,
    vessel_mmsi: vessel.mmsi,
    finding_type: findingType,
    severity,
    started_at: vessel.event_time,
    details,
  }
}

function createAlert(tenantId: string, finding: FindingRow, artifactIds: string[], message: string, freshnessMs: number, sourceState: AlertRow["source_state"]): AlertRow {
  return {
    id: randomUUID(),
    tenant_id: tenantId,
    finding_id: finding.id,
    artifact_ids: artifactIds,
    vessel_mmsi: finding.vessel_mmsi,
    category: finding.finding_type,
    severity: finding.severity,
    status: "OPEN",
    opened_at: new Date().toISOString(),
    data_freshness_ms: freshnessMs,
    source_state: sourceState,
    message,
  }
}

export class IngestWorker {
  private readonly config: AppConfig
  private readonly store: SupabaseStore

  constructor(config: AppConfig, store: SupabaseStore) {
    this.config = config
    this.store = store
  }

  async ingest(rawBody: Buffer, context: RouteContext) {
    let payload: unknown = null
    try {
      payload = JSON.parse(rawBody.toString("utf8")) as IngestPayload
    } catch {
      await this.store.transaction(async () => {
        await this.store.ensureTenant(context.tenantId ?? "unknown")
        await this.store.appendAudit(context, "INGEST_REJECTED", "ingest_payload", { id: randomUUID() }, null, { reason: "invalid_json" })
      })
      return { status: 400, body: { error: "Malformed JSON payload" } }
    }

    if (!validateIngestPayload(payload)) {
      const tenantId =
        payload && typeof payload === "object" && "tenant_id" in payload && typeof payload.tenant_id === "string"
          ? payload.tenant_id
          : context.tenantId ?? "unknown"
      await this.store.transaction(async () => {
        await this.store.ensureTenant(tenantId)
        await this.store.appendAudit({ ...context, tenantId }, "INGEST_REJECTED", "ingest_payload", { id: randomUUID() }, null, { reason: "schema_validation_failed" })
      })
      return { status: 400, body: { error: "Schema validation failed" } }
    }

    const artifactId = randomUUID()
    const now = new Date().toISOString()
    const sha256 = sha256Hex(rawBody)
    const rawBlobPath = await this.store.persistRawBlob(artifactId, rawBody)
    const ingestTime = new Date().toISOString()

    await this.store.transaction(async () => {
      await this.store.ensureTenant(payload.tenant_id)
      const artifact: ArtifactRow = {
        id: artifactId,
        tenant_id: payload.tenant_id,
        ingest_ts: now,
        event_time: payload.vessels[0]?.event_time ?? now,
        ingest_time: ingestTime,
        sha256_hex: sha256,
        raw_blob_path: rawBlobPath,
        source_feed: payload.source_feed,
        parsed_fields: payload as unknown as Record<string, unknown>,
      }
      await this.store.insertArtifact(artifact)
      await this.store.appendAudit({ ...context, tenantId: payload.tenant_id }, "INGEST_ACCEPTED", "artifact", artifact)

      for (const vessel of payload.vessels) {
        const previous = this.store.vesselStatesForTenant(payload!.tenant_id)
          .filter((entry) => entry.vessel_mmsi === vessel.mmsi)
          .sort((left, right) => Date.parse(right.ingest_time) - Date.parse(left.ingest_time))[0]

        const eventTime = Date.parse(vessel.event_time)
        const freshnessMs = Math.max(0, Date.now() - eventTime)
        let lat = vessel.lat
        let lon = vessel.lon
        const statusFlags: string[] = []
        const clusterId = clusterIdForPoint(vessel.lat, vessel.lon)
        const artifactIds = [artifactId]

        if (previous) {
          const dtHours = Math.max(1 / 3600, (eventTime - Date.parse(previous.event_time)) / 3_600_000)
          const impliedSpeed = haversineKm(previous.lat, previous.lon, vessel.lat, vessel.lon) / 1.852 / dtHours
          if (impliedSpeed > this.config.maxVesselSpeedKnots) {
            statusFlags.push("POSITION_SUSPECT")
            lat = previous.lat
            lon = previous.lon

            const finding = createDeterministicFinding(
              payload.tenant_id,
              artifactId,
              vessel,
              "SPOOFING_CANDIDATE",
              "CRITICAL",
              {
                prior_artifact_id: previous.artifact_id,
                suspect_artifact_id: artifactId,
                implied_speed_knots: Number(impliedSpeed.toFixed(2)),
              },
            )
            await this.store.insertFinding(finding)
            const alert = createAlert(
              payload.tenant_id,
              finding,
              [previous.artifact_id, artifactId],
              "Position suspect until a confirming fix arrives.",
              freshnessMs,
              "degraded",
            )
            await this.store.insertAlert(alert)
            await this.store.appendAudit({ ...context, tenantId: payload.tenant_id }, "INGEST_ACCEPTED", "finding", finding)
            await this.store.appendAudit({ ...context, tenantId: payload.tenant_id }, "INGEST_ACCEPTED", "alert", alert)
          }
        }

        const vesselState: VesselStateRow = {
          id: randomUUID(),
          tenant_id: payload.tenant_id,
          artifact_id: artifactId,
          vessel_mmsi: vessel.mmsi,
          vessel_name: vessel.name,
          imo: vessel.imo ?? "",
          lat,
          lon,
          heading: vessel.heading,
          speed: vessel.speed,
          destination: vessel.destination ?? "",
          ais_status: vessel.ais_status,
          source_feed: payload.source_feed,
          cluster_id: clusterId,
          event_time: vessel.event_time,
          ingest_time: ingestTime,
          status_flags: statusFlags,
        }
        await this.store.insertVesselState(vesselState)
        await this.store.appendAudit({ ...context, tenantId: payload.tenant_id }, "INGEST_ACCEPTED", "vessel_state", vesselState)

        if (vessel.ais_status === "dark") {
          const finding = createDeterministicFinding(
            payload.tenant_id,
            artifactId,
            vessel,
            "DARK_ACTIVITY",
            severityFromStatus(vessel.ais_status),
            { artifact_id: artifactId, vessel_mmsi: vessel.mmsi },
          )
          await this.store.insertFinding(finding)
          const alert = createAlert(
            payload.tenant_id,
            finding,
            artifactIds,
            "Deterministic dark-activity alert from authoritative ingest.",
            freshnessMs,
            "validated",
          )
          await this.store.insertAlert(alert)
          await this.store.appendAudit({ ...context, tenantId: payload.tenant_id }, "INGEST_ACCEPTED", "finding", finding)
          await this.store.appendAudit({ ...context, tenantId: payload.tenant_id }, "INGEST_ACCEPTED", "alert", alert)
        }
      }
    })

    return { status: 202, body: { accepted: true, artifact_id: artifactId, sha256_hex: sha256 } }
  }
}
