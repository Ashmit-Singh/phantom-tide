import test from "node:test"
import assert from "node:assert/strict"
import { createFeedLossController } from "../src/data/feed-loss-state.ts"
import { getReplayArtifacts } from "../server/api/replay.ts"
import { FileBackedStore } from "../server/db/store.ts"
import { createTestConfig } from "./helpers.ts"
import { BoardingPackageInternals } from "../server/v2/boarding-package.ts"

test("T7 feed loss transitions to degraded after timeout", async () => {
  let degraded = false
  const controller = createFeedLossController(10, () => {
    degraded = true
  })

  controller.onConnectionLost()
  await new Promise((resolve) => setTimeout(resolve, 20))
  controller.dispose()

  assert.equal(degraded, true)
})

test("T8 replay returns only artifacts with ingest_time <= cutoff", async () => {
  const config = await createTestConfig()
  const store = new FileBackedStore(config)
  await store.init()

  await store.transaction(async (state) => {
    state.artifacts.push(
      {
        id: "a1",
        tenant_id: "tenant-a",
        ingest_ts: "2026-04-15T00:00:00.000Z",
        event_time: "2026-04-15T00:00:00.000Z",
        ingest_time: "2026-04-15T00:00:00.000Z",
        sha256_hex: "1",
        raw_blob_path: "blob-1",
        source_feed: "AIS",
        parsed_fields: { incident_id: "incident-1" },
      },
      {
        id: "a2",
        tenant_id: "tenant-a",
        ingest_ts: "2026-04-15T01:00:00.000Z",
        event_time: "2026-04-15T01:00:00.000Z",
        ingest_time: "2026-04-15T01:00:00.000Z",
        sha256_hex: "2",
        raw_blob_path: "blob-2",
        source_feed: "AIS",
        parsed_fields: { incident_id: "incident-1" },
      },
    )
  })

  const result = await getReplayArtifacts("incident-1", "2026-04-15T00:30:00.000Z", {
    traceId: "t8",
    tenantId: "tenant-a",
    actorId: "analyst-1",
    role: "analyst",
  }, store)

  assert.equal(result.status, 200)
  assert.deepEqual(result.body.artifacts.map((artifact: { id: string }) => artifact.id), ["a1"])
})

test("T9 boarding package chain_hash uses ordered artifact UUID list", () => {
  const hash = BoardingPackageInternals.chainHash(["uuid-1", "uuid-2", "uuid-3"])
  const reordered = BoardingPackageInternals.chainHash(["uuid-3", "uuid-2", "uuid-1"])
  assert.notEqual(hash, reordered)
})
