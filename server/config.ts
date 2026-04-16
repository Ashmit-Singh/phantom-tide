import { readFileSync } from "node:fs"
import path from "node:path"
import type { TenantMode } from "./types.ts"

function requiredEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

function parseNumber(name: string, fallback: number): number {
  const value = process.env[name]
  if (!value) return fallback
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid numeric env ${name}`)
  }
  return parsed
}

function parseTenantMode(value: string | undefined): TenantMode {
  if (value === "operational" || value === "demo" || value === "training" || value === "test") {
    return value
  }
  throw new Error("TENANT_MODE must be one of operational, demo, training, test.")
}

function parseOrigins(value: string | undefined): string[] {
  if (!value) return []
  return value.split(",").map((entry) => entry.trim()).filter(Boolean)
}

export interface AppConfig {
  port: number
  tenantMode: TenantMode
  authPublicKeyPem: string
  authPrivateKeyPem: string
  corsAllowedOrigins: string[]
  dataStorePath: string
  objectStoreDir: string
  feedLossTimeoutMs: number
  lateDataToleranceMs: number
  maxVesselSpeedKnots: number
  spoofingConfirmationWindowMs: number
  blobUrlSecret: string
  nodeEnv: string
}

export function loadConfig(): AppConfig {
  const authPublicKeyPath = requiredEnv("AUTH_PUBLIC_KEY_PATH")
  const authPrivateKeyPath = requiredEnv("AUTH_PRIVATE_KEY_PATH")
  const tenantMode = parseTenantMode(requiredEnv("TENANT_MODE"))
  const corsAllowedOrigins = parseOrigins(process.env.CORS_ALLOWED_ORIGINS)
  const nodeEnv = process.env.NODE_ENV || "development"

  if (nodeEnv === "production" && corsAllowedOrigins.length > 2) {
    process.stderr.write(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: "warn",
        tenant_id: null,
        trace_id: "startup",
        event: "cors.allowlist.large",
        allowed_origins: corsAllowedOrigins.length,
      }) + "\n",
    )
  }

  return {
    port: parseNumber("PORT", 8000),
    tenantMode,
    authPublicKeyPem: readFileSync(authPublicKeyPath, "utf8"),
    authPrivateKeyPem: readFileSync(authPrivateKeyPath, "utf8"),
    corsAllowedOrigins,
    dataStorePath: process.env.DATA_STORE_PATH || path.join(process.cwd(), "server", "data", "runtime-db.json"),
    objectStoreDir: process.env.OBJECT_STORE_DIR || path.join(process.cwd(), "server", "data", "object-store"),
    feedLossTimeoutMs: parseNumber("FEED_LOSS_TIMEOUT_MS", 10_000),
    lateDataToleranceMs: parseNumber("LATE_DATA_TOLERANCE_MS", 30_000),
    maxVesselSpeedKnots: parseNumber("MAX_VESSEL_SPEED_KNOTS", 35),
    spoofingConfirmationWindowMs: parseNumber("SPOOFING_CONFIRMATION_WINDOW_MS", 120_000),
    blobUrlSecret: requiredEnv("BLOB_URL_SECRET"),
    nodeEnv,
  }
}
