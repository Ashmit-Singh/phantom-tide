import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { verifyNarrativeSummary } from "../server/api/brief.ts"
import type { NarrativeSummary } from "../server/types.ts"

test("T5 append-only trigger exists for artifact updates", async () => {
  const schema = await readFile(path.join(process.cwd(), "server", "v2", "schema.sql"), "utf8")
  assert.match(schema, /create trigger prov_artifacts_immutable_guard/i)
  assert.match(schema, /before update or delete on prov\.artifacts/i)
})

test("T6 reconciler does not import writable stores and returns read-only narrative", async () => {
  const source = await readFile(path.join(process.cwd(), "src", "data", "reconciler-agent.ts"), "utf8")
  assert.doesNotMatch(source, /@\/stores\//)

  // Verify that the module returns a Readonly NarrativeSummary type and has no store dispatch
  assert.doesNotMatch(source, /dispatch/)
  assert.doesNotMatch(source, /\.setState/)
  assert.doesNotMatch(source, /useVesselStore/)
  assert.doesNotMatch(source, /useAlertStore/)

  // Verify the return type conforms to NarrativeSummary shape
  assert.match(source, /summary_text/)
  assert.match(source, /generated_at/)
  assert.match(source, /model_id/)
  assert.match(source, /artifact_ids_cited/)
  assert.match(source, /confidence_label/)
})

test("T10 citation verifier returns warnings when claim fields mismatch artifact", () => {
  const summary: NarrativeSummary = {
    summary_text: "Narrative without cited MMSI or coordinates.",
    generated_at: new Date().toISOString(),
    model_id: "deterministic",
    artifact_ids_cited: ["artifact-1"],
    confidence_label: "HIGH",
  }

  const result = verifyNarrativeSummary(summary, [{
    id: "artifact-1",
    tenant_id: "tenant-a",
    ingest_ts: "2026-04-15T00:00:00.000Z",
    event_time: "2026-04-15T00:00:00.000Z",
    ingest_time: "2026-04-15T00:00:00.000Z",
    sha256_hex: "abc",
    raw_blob_path: "blob",
    source_feed: "AIS",
    parsed_fields: {
      vessels: [{ mmsi: "123456789", lat: 10.123, lon: 20.456, event_time: "2026-04-15T00:00:00.000Z" }],
    },
  }])

  assert.equal(result.confidenceLabel, "LOW")
  assert.ok(result.citationWarnings.length > 0)
})
