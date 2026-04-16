import { mkdir, writeFile, readFile } from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"
import { createClient, SupabaseClient } from "@supabase/supabase-js"
import type { AppConfig } from "../config.ts"
import { stableHash } from "./hash.ts"
import type {
  AlertRow,
  ArtifactRow,
  AuditEventType,
  AuditLogRow,
  FindingRow,
  OperatorFeedbackRow,
  ReplayAnnotationRow,
  RouteContext,
  TenantRow,
  VesselStateRow,
} from "../types.ts"

// Replaces the heavy DatabaseState with isolated O(1) hash maps bound to Supabase backend
export class SupabaseStore {
  private readonly config: AppConfig
  private supabase: SupabaseClient | null = null

  // Fast O(1) streaming hashes for Node Event Loop 
  private tenants = new Map<string, TenantRow>()
  private artifacts = new Map<string, ArtifactRow>()
  private vessel_states = new Map<string, VesselStateRow>()
  private findings = new Map<string, FindingRow>()
  private alerts = new Map<string, AlertRow>()
  private audit_logs = new Map<string, AuditLogRow>()
  private operator_feedbacks = new Map<string, OperatorFeedbackRow>()
  private replay_annotations = new Map<string, ReplayAnnotationRow>()

  // A queue for coordinating what was formerly "transaction" barriers 
  private queue: Promise<unknown> = Promise.resolve()

  constructor(config: AppConfig) {
    this.config = config
    if (config.supabaseUrl && config.supabaseKey) {
      this.supabase = createClient(config.supabaseUrl, config.supabaseKey)
    }
  }

  async init() {
    await mkdir(this.config.objectStoreDir, { recursive: true })
    // If Supabase is connected, we would bulk-load memory maps here.
    // For demo constraints, we initialize clean structures.
  }

  // Mock transaction block that just chains promises (maintains O(1) API compatibility)
  async transaction<T>(mutator: (store: SupabaseStore) => Promise<T> | T): Promise<T> {
    const next = this.queue.then(async () => {
      return mutator(this)
    })
    this.queue = next.then(() => undefined, () => undefined)
    return next
  }

  async readOnly<T>(reader: (store: SupabaseStore) => Promise<T> | T): Promise<T> {
    return reader(this)
  }

  // ---- MUTATION & POSTGRES UPSERTS O(1) ----

  async ensureTenant(tenantId: string): Promise<TenantRow> {
    let tenant = this.tenants.get(tenantId)
    if (!tenant) {
      tenant = { id: tenantId, name: tenantId, mode: this.config.tenantMode }
      this.tenants.set(tenantId, tenant)
      if (this.supabase) {
        await this.supabase.from("tenants").upsert(tenant).catch(console.error)
      }
    }
    return tenant
  }

  async appendAudit(
    context: RouteContext,
    eventType: AuditEventType,
    entityType: string,
    entity: unknown,
    beforeHash: string | null = null,
    extra: Record<string, unknown> = {},
  ) {
    const entityId = entity && typeof entity === "object" && "id" in entity ? String((entity as { id: unknown }).id) : randomUUID()
    const row: AuditLogRow = {
      id: randomUUID(),
      tenant_id: context.tenantId ?? "unknown",
      actor_id: context.actorId,
      event_type: eventType,
      entity_type: entityType,
      entity_id: entityId,
      before_hash: beforeHash,
      after_hash: stableHash(entity),
      created_at: new Date().toISOString(),
      context: extra,
    }
    this.audit_logs.set(row.id, row)
    if (this.supabase) {
        await this.supabase.from("audit_logs").insert(row).catch(console.error)
    }
  }

  async persistRawBlob(artifactId: string, rawBody: Buffer): Promise<string> {
    const blobPath = path.join(this.config.objectStoreDir, `${artifactId}.blob`)
    await writeFile(blobPath, rawBody)
    // Optional: write buffer to Supabase Storage Bucket here.
    return blobPath
  }

  async insertAlert(row: AlertRow) {
    this.alerts.set(row.id, row)
    if (this.supabase) {
      this.supabase.from("alerts").insert(row).catch(console.error)
    }
  }
  
  async insertArtifact(row: ArtifactRow) {
    this.artifacts.set(row.id, row)
    if (this.supabase) {
      this.supabase.from("artifacts").insert(row).catch(console.error)
    }
  }

  async insertFeedback(row: OperatorFeedbackRow) {
    this.operator_feedbacks.set(row.id, row)
    if (this.supabase) {
      this.supabase.from("operator_feedback").insert(row).catch(console.error)
    }
  }
  
  async insertVesselState(row: VesselStateRow) {
      this.vessel_states.set(`${row.tenant_id}-${row.mmsi}`, row)
      if (this.supabase) {
        this.supabase.from("vessel_state").upsert(row).catch(console.error)
      }
  }

  async insertFinding(row: FindingRow) {
      this.findings.set(row.id, row)
      if (this.supabase) {
          this.supabase.from("findings").upsert(row).catch(console.error)
      }
  }

  // ---- MEMORY LOOKUPS O(1) ----

  artifactById(tenantId: string, artifactId: string): ArtifactRow | null {
    const artifact = this.artifacts.get(artifactId)
    return artifact?.tenant_id === tenantId ? artifact : null
  }

  alertById(tenantId: string, alertId: string): AlertRow | null {
    const alert = this.alerts.get(alertId)
    return alert?.tenant_id === tenantId ? alert : null
  }

  findingById(tenantId: string, findingId: string): FindingRow | null {
    const finding = this.findings.get(findingId)
    return finding?.tenant_id === tenantId ? finding : null
  }

  vesselStatesForTenant(tenantId: string): VesselStateRow[] {
    return Array.from(this.vessel_states.values()).filter(row => row.tenant_id === tenantId)
  }

  feedbackForTenant(tenantId: string): OperatorFeedbackRow[] {
    return Array.from(this.operator_feedbacks.values()).filter(row => row.tenant_id === tenantId)
  }

  replayAnnotationsForIncident(incidentId: string, tenantId: string): ReplayAnnotationRow[] {
    return Array.from(this.replay_annotations.values()).filter(row => row.incident_id === incidentId && row.id.startsWith(tenantId))
  }

  getAllAuditLogs(): AuditLogRow[] {
    return Array.from(this.audit_logs.values())
  }
  
  getAllAlerts(): AlertRow[] {
      return Array.from(this.alerts.values())
  }

  getAllArtifacts(): ArtifactRow[] {
      return Array.from(this.artifacts.values())
  }
}
