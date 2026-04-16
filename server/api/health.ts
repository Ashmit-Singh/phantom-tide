import type { AppConfig } from "../config.ts"
import type { SupabaseStore } from "../db/store.ts"

export async function getReadiness(config: AppConfig, store: SupabaseStore) {
  const failures: string[] = []

  try {
    await store.readOnly(() => store.getAllAuditLogs().length)
  } catch {
    failures.push("db_connection")
  }

  if (!config.authPublicKeyPem.trim()) failures.push("auth_public_key")
  if (!config.tenantMode) failures.push("tenant_mode")

  return {
    status: failures.length === 0 ? 200 : 503,
    body: {
      ready: failures.length === 0,
      failures,
      ingest_worker_running: true,
    },
  }
}
