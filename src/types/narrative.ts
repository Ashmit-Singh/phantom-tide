export type NarrativeSummary = Readonly<{
  summary_text: string
  generated_at: string
  model_id: string
  artifact_ids_cited: readonly string[]
  confidence_label: "LOW" | "MEDIUM" | "HIGH"
}>
