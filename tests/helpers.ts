import { generateKeyPairSync } from "node:crypto"
import { mkdtemp, writeFile } from "node:fs/promises"
import path from "node:path"
import os from "node:os"
import type { AppConfig } from "../server/config.ts"

export async function createTestConfig(): Promise<AppConfig> {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "sentinel-test-"))
  const keyPair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { format: "pem", type: "spki" },
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
  })

  const publicKeyPath = path.join(tempRoot, "public.pem")
  const privateKeyPath = path.join(tempRoot, "private.pem")
  await writeFile(publicKeyPath, keyPair.publicKey, "utf8")
  await writeFile(privateKeyPath, keyPair.privateKey, "utf8")

  return {
    port: 0,
    tenantMode: "operational",
    authPublicKeyPem: keyPair.publicKey,
    authPrivateKeyPem: keyPair.privateKey,
    corsAllowedOrigins: ["http://localhost:5173"],
    dataStorePath: path.join(tempRoot, "runtime-db.json"),
    objectStoreDir: path.join(tempRoot, "object-store"),
    feedLossTimeoutMs: 25,
    lateDataToleranceMs: 30_000,
    maxVesselSpeedKnots: 35,
    spoofingConfirmationWindowMs: 120_000,
    blobUrlSecret: "test-secret",
    nodeEnv: "test",
  }
}
