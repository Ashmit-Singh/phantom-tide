import test from "node:test"
import assert from "node:assert/strict"
import { FileBackedStore } from "../server/db/store.ts"
import { IngestWorker } from "../server/ingest/ingest-worker.ts"
import { createTestConfig } from "./helpers.ts"

test("T1 ingest worker rejects malformed payload and writes audit log row", async () => {
  const config = await createTestConfig()
  const store = new FileBackedStore(config)
  await store.init()
  const worker = new IngestWorker(config, store)

  const result = await worker.ingest(Buffer.from("{bad json", "utf8"), {
    traceId: "t1",
    tenantId: "tenant-a",
    actorId: "svc",
    role: "service_account",
  })

  assert.equal(result.status, 400)
  const auditRows = await store.readOnly((state) => state.audit_log)
  assert.equal(auditRows.length, 1)
  assert.equal(auditRows[0]?.event_type, "INGEST_REJECTED")
})

test("T2 ingest worker writes artifact with correct sha256_hex", async () => {
  const config = await createTestConfig()
  const store = new FileBackedStore(config)
  await store.init()
  const worker = new IngestWorker(config, store)
  const rawBody = Buffer.from(JSON.stringify({
    tenant_id: "tenant-a",
    source_feed: "AIS",
    vessels: [{
      mmsi: "123456789",
      name: "TEST",
      lat: 1,
      lon: 2,
      heading: 90,
      speed: 12,
      ais_status: "active",
      event_time: "2026-04-15T00:00:00.000Z",
    }],
  }), "utf8")

  const result = await worker.ingest(rawBody, {
    traceId: "t2",
    tenantId: "tenant-a",
    actorId: "svc",
    role: "service_account",
  })

  assert.equal(result.status, 202)
  const artifacts = await store.readOnly((state) => state.artifacts)
  assert.equal(artifacts.length, 1)
  assert.equal(artifacts[0]?.sha256_hex, result.body.sha256_hex)
})
