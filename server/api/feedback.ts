import { randomUUID } from "node:crypto"
import type { SupabaseStore } from "../db/store.ts"
import type { RouteContext, OperatorFeedbackRow } from "../types.ts"

interface FeedbackPayload {
  artifact_id: string
  alert_id: string
  outcome_label: "TRUE_POSITIVE" | "FALSE_POSITIVE" | "ESCALATED" | "DISMISSED"
  notes: string
}

export async function recordFeedback(payload: FeedbackPayload, context: RouteContext, store: SupabaseStore) {
  return store.transaction(async () => {
    const row: OperatorFeedbackRow = {
      id: randomUUID(),
      analyst_id: context.actorId ?? "unknown",
      tenant_id: context.tenantId ?? "unknown",
      artifact_id: payload.artifact_id,
      alert_id: payload.alert_id,
      outcome_label: payload.outcome_label,
      notes: payload.notes,
      created_at: new Date().toISOString(),
    }
    await store.insertFeedback(row)
    await store.appendAudit(context, "FEEDBACK_RECORDED", "operator_feedback", row)
    return { status: 201, body: row }
  })
}

export async function getOutcomeMetrics(context: RouteContext, store: SupabaseStore) {
  return store.readOnly(() => {
    const feedback = store.feedbackForTenant(context.tenantId ?? "")
    const total = feedback.length || 1
    const byLabel = (label: FeedbackPayload["outcome_label"]) => feedback.filter((entry) => entry.outcome_label === label).length
    const alerts = store.getAllAlerts().filter((row) => row.tenant_id === context.tenantId)
    const meanBoardingLatencyMs = 0

    return {
      status: 200,
      body: {
        tenant_id: context.tenantId,
        true_positive_rate: byLabel("TRUE_POSITIVE") / total,
        false_positive_rate: byLabel("FALSE_POSITIVE") / total,
        escalation_rate: byLabel("ESCALATED") / total,
        mean_time_to_boarding_package_ms: meanBoardingLatencyMs,
        alert_count: alerts.length,
      },
    }
  })
}
