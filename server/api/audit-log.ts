import type { SupabaseStore } from "../db/store.ts"
import type { RouteContext } from "../types.ts"

export async function getAuditLog(context: RouteContext, store: SupabaseStore) {
  return store.readOnly(() => ({
    status: 200,
    body: store.getAllAuditLogs().filter((entry) => entry.tenant_id === context.tenantId),
  }))
}
