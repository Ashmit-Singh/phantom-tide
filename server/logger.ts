import type { RouteContext } from "./types.ts"

type Level = "info" | "warn" | "error"

export function log(level: Level, event: string, context: Partial<RouteContext>, details: Record<string, unknown> = {}) {
  process.stdout.write(
    JSON.stringify({
      ts: new Date().toISOString(),
      level,
      tenant_id: context.tenantId ?? null,
      trace_id: context.traceId ?? "unknown",
      actor_id: context.actorId ?? null,
      event,
      ...details,
    }) + "\n",
  )
}
