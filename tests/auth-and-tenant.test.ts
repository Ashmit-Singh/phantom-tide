import test from "node:test"
import assert from "node:assert/strict"
import { signJwtEnvelope } from "../server/security/jwt.ts"
import { authenticateRequest } from "../server/auth/jwt-middleware.ts"
import { FileBackedStore } from "../server/db/store.ts"
import { createTestConfig } from "./helpers.ts"

test("T3 auth middleware rejects missing JWT on protected requests", async () => {
  const config = await createTestConfig()
  assert.throws(() => authenticateRequest({ headers: {} } as never, config), /Missing bearer token/)
})

test("T4 tenant A cannot read tenant B artifact", async () => {
  const config = await createTestConfig()
  const store = new FileBackedStore(config)
  await store.init()

  await store.transaction(async (state) => {
    state.artifacts.push({
      id: "artifact-a",
      tenant_id: "tenant-a",
      ingest_ts: "2026-04-15T00:00:00.000Z",
      event_time: "2026-04-15T00:00:00.000Z",
      ingest_time: "2026-04-15T00:00:00.000Z",
      sha256_hex: "abc",
      raw_blob_path: "blob",
      source_feed: "AIS",
      parsed_fields: {},
    })
  })

  const artifact = await store.readOnly((state) => store.artifactById(state, "tenant-b", "artifact-a"))
  assert.equal(artifact, null)
})

test("auth helper verifies signed RS256 token for protected flows", async () => {
  const config = await createTestConfig()
  const signed = signJwtEnvelope({
    sub: "analyst-1",
    tenant_id: "tenant-a",
    role: "analyst",
    exp: Math.floor(Date.now() / 1000) + 60,
  }, config.authPrivateKeyPem)

  const claims = authenticateRequest({
    headers: { authorization: `Bearer ${signed.token}` },
  } as never, config)

  assert.equal(claims.tenant_id, "tenant-a")
  assert.equal(claims.role, "analyst")
})
