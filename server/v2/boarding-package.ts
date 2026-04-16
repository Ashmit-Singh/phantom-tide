import { createHash } from "node:crypto"
import type { AppConfig } from "../config.ts"
import { createBlobSignature } from "../http.ts"
import type { SupabaseStore } from "../db/store.ts"
import { signJwtEnvelope } from "../security/jwt.ts"
import type { RouteContext } from "../types.ts"

function chainHash(artifactIds: string[]): string {
  return createHash("sha256").update(artifactIds.join(","), "utf8").digest("hex")
}

export async function buildBoardingPackage(alertId: string, baseUrl: string, context: RouteContext, store: SupabaseStore, config: AppConfig) {
  return store.transaction(async () => {
    const tenantId = context.tenantId ?? ""
    const alert = store.alertById(tenantId, alertId)
    if (!alert) {
      return { status: 404, body: { error: "Alert not found" } }
    }

    const expiresAt = Date.now() + 15 * 60_000
    const artifacts = alert.artifact_ids
      .map((artifactId) => store.artifactById(tenantId, artifactId))
      .filter((artifact): artifact is NonNullable<typeof artifact> => artifact !== null)
    const artifactIds = artifacts.map((artifact) => artifact.id)
    const packageBody = {
      alert_id: alert.id,
      artifact_ids: artifactIds,
      chain_hash: chainHash(artifactIds),
      raw_blob_urls: artifacts.map((artifact) => {
        const signature = createBlobSignature(config.blobUrlSecret, artifact.id, expiresAt)
        return `${baseUrl}/api/v2/raw-blob/${artifact.id}?expires_at=${expiresAt}&signature=${signature}`
      }),
    }
    const signed = signJwtEnvelope(packageBody, config.authPrivateKeyPem)
    await store.appendAudit(context, "BOARDING_PACKAGE_CREATED", "alert", alert)
    return {
      status: 200,
      body: {
        ...packageBody,
        authoritative_envelope: signed,
      },
    }
  })
}

export const BoardingPackageInternals = {
  chainHash,
}
