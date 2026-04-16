import type { SupabaseStore } from "../db/store.ts"
import type { RouteContext } from "../types.ts"

export async function getReplayArtifacts(incidentId: string, cutoffTs: string, context: RouteContext, store: SupabaseStore) {
  return store.readOnly(() => {
    const tenantId = context.tenantId ?? ""
    const artifacts = store.getAllArtifacts()
      .filter((artifact) => artifact.tenant_id === tenantId)
      .filter((artifact) => {
        const fields = artifact.parsed_fields as { incident_id?: unknown }
        return (typeof fields.incident_id === "string" ? fields.incident_id : incidentId) === incidentId
      })
      .filter((artifact) => Date.parse(artifact.ingest_time) <= Date.parse(cutoffTs))
      .sort((left, right) => Date.parse(left.event_time) - Date.parse(right.event_time))

    return {
      status: 200,
      body: {
        incident_id: incidentId,
        cutoff_ts: cutoffTs,
        artifacts,
      },
    }
  })
}
