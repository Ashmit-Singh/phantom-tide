import { createServer } from "node:http"
import { readFile } from "node:fs/promises"
import { URL } from "node:url"
import { loadConfig } from "./config.ts"
import { authenticateRequest, assertRole } from "./auth/jwt-middleware.ts"
import { SupabaseStore } from "./db/store.ts"
import { getBriefByAlertId } from "./api/brief.ts"
import { buildBoardingPackage } from "./v2/boarding-package.ts"
import { getAuditLog } from "./api/audit-log.ts"
import { recordFeedback, getOutcomeMetrics } from "./api/feedback.ts"
import { getReplayArtifacts } from "./api/replay.ts"
import { getReadiness } from "./api/health.ts"
import { ensureCors, readBody, readJson, sendJson, traceIdFromRequest, verifyBlobSignature } from "./http.ts"
import { IngestWorker } from "./ingest/ingest-worker.ts"
import { log } from "./logger.ts"
import type { Role, RouteContext } from "./types.ts"
import { z } from "zod"
import { attachWebSocketMultiplexer } from "./ws-multiplexer.ts"
import { globalOfacWorker } from "./workers/ofac-worker.ts"

const activeBriefRequests = new Set<string>()

const config = loadConfig()
const store = new SupabaseStore(config)
const ingestWorker = new IngestWorker(config, store)

function roleAllowed(role: Role | null, allowed: readonly Role[]) {
  if (!role) return false
  return allowed.includes(role)
}

async function start() {
  await store.init()

  const server = createServer(async (req, res) => {
    const traceId = traceIdFromRequest(req)
    const origin = ensureCors(req, res, config)
    if (req.method === "OPTIONS") {
      return
    }

    const requestUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`)
    const pathname = requestUrl.pathname
    const baseContext: RouteContext = {
      traceId,
      tenantId: null,
      actorId: null,
      role: null,
    }

    try {
      if (req.method === "GET" && pathname === "/health/ready") {
        const ready = await getReadiness(config, store)
        sendJson(res, ready.status, ready.body, origin)
        return
      }

      if (req.method === "GET" && pathname === "/api/health") {
        sendJson(res, 200, { status: "ok", tenant_mode: config.tenantMode }, origin)
        return
      }

      const claims = authenticateRequest(req, config)
      const context: RouteContext = {
        traceId,
        tenantId: claims.tenant_id,
        actorId: claims.sub,
        role: claims.role,
      }

      if (req.method === "POST" && pathname === "/api/v2/ingest") {
        assertRole(claims, ["service_account"])
        if (req.headers.origin) {
          sendJson(res, 403, { error: "Authoritative ingest cannot originate from a browser" }, origin)
          return
        }
        const body = await readBody(req)
        const result = await ingestWorker.ingest(body, context)
        log("info", "ingest.request", context, { status: result.status })
        sendJson(res, result.status, result.body, origin)
        return
      }

      if (req.method === "GET" && pathname.startsWith("/api/v2/brief/")) {
        if (!roleAllowed(claims.role, ["analyst", "watch_commander", "interdiction_officer", "admin", "auditor"])) {
          sendJson(res, 403, { error: "Forbidden" }, origin)
          return
        }
        const alertId = pathname.split("/").pop() || ""
        if (activeBriefRequests.has(alertId)) {
          sendJson(res, 429, { error: "Concurrency limit exceeded for alert" }, origin)
          return
        }
        activeBriefRequests.add(alertId)
        try {
          const result = await getBriefByAlertId(alertId, context, store, config)
          sendJson(res, result.status, result.body, origin)
        } finally {
          activeBriefRequests.delete(alertId)
        }
        return
      }

      if (req.method === "POST" && pathname === "/api/v2/boarding-package") {
        assertRole(claims, ["interdiction_officer", "admin"])
        const BoardingPackageSchema = z.object({ alert_id: z.string() })
        const payload = BoardingPackageSchema.parse(await readJson(req))
        const baseUrl = `http://${req.headers.host || "localhost"}`
        const result = await buildBoardingPackage(payload.alert_id, baseUrl, context, store, config)
        sendJson(res, result.status, result.body, origin)
        return
      }

      if (req.method === "GET" && pathname === "/api/v2/audit-log") {
        assertRole(claims, ["auditor", "admin"])
        const result = await getAuditLog(context, store)
        sendJson(res, result.status, result.body, origin)
        return
      }

      if (req.method === "POST" && pathname === "/api/v2/feedback") {
        if (!roleAllowed(claims.role, ["analyst", "watch_commander", "interdiction_officer", "admin", "auditor"])) {
          sendJson(res, 403, { error: "Forbidden" }, origin)
          return
        }
        const FeedbackSchema = z.object({
          artifact_id: z.string(),
          alert_id: z.string(),
          outcome_label: z.enum(["TRUE_POSITIVE", "FALSE_POSITIVE", "ESCALATED", "DISMISSED"]),
          notes: z.string()
        })
        const payload = FeedbackSchema.parse(await readJson(req))
        const result = await recordFeedback(payload, context, store)
        sendJson(res, result.status, result.body, origin)
        return
      }

      if (req.method === "GET" && pathname === "/api/v2/metrics/outcomes") {
        assertRole(claims, ["watch_commander", "interdiction_officer", "admin"])
        const result = await getOutcomeMetrics(context, store)
        sendJson(res, result.status, result.body, origin)
        return
      }

      if (req.method === "POST" && pathname === "/api/v2/replay") {
        if (!roleAllowed(claims.role, ["analyst", "watch_commander", "interdiction_officer", "admin", "auditor"])) {
          sendJson(res, 403, { error: "Forbidden" }, origin)
          return
        }
        const ReplaySchema = z.object({ incident_id: z.string(), cutoff_ts: z.string() })
        const payload = ReplaySchema.parse(await readJson(req))
        const result = await getReplayArtifacts(payload.incident_id, payload.cutoff_ts, context, store)
        sendJson(res, result.status, result.body, origin)
        return
      }

      if (req.method === "GET" && pathname.startsWith("/api/v2/raw-blob/")) {
        if (!roleAllowed(claims.role, ["analyst", "watch_commander", "interdiction_officer", "admin", "auditor"])) {
          sendJson(res, 403, { error: "Forbidden" }, origin)
          return
        }
        const artifactId = pathname.split("/").pop() || ""
        const expiresAt = Number(requestUrl.searchParams.get("expires_at"))
        const signature = requestUrl.searchParams.get("signature") || ""
        if (!Number.isFinite(expiresAt) || expiresAt < Date.now() || !verifyBlobSignature(config.blobUrlSecret, artifactId, expiresAt, signature)) {
          sendJson(res, 403, { error: "Invalid raw blob signature" }, origin)
          return
        }
        const artifact = await store.readOnly((state) => store.artifactById(state, context.tenantId ?? "", artifactId))
        if (!artifact) {
          sendJson(res, 404, { error: "Artifact not found" }, origin)
          return
        }
        const blob = await readFile(artifact.raw_blob_path)
        res.writeHead(200, { "Content-Type": "application/octet-stream" })
        res.end(blob)
        return
      }

      if (req.method === "POST" && pathname === "/api/v2/validate") {
        if (config.nodeEnv === "production") {
          sendJson(res, 403, { error: "Forbidden" }, origin)
          return
        }
        const payload = await readJson<unknown>(req)
        sendJson(res, 200, { valid: payload !== null }, origin)
        return
      }

      sendJson(res, 403, { error: "Forbidden" }, origin)
    } catch (error) {
      if (error instanceof z.ZodError) {
        log("warn", "request.invalid_schema", baseContext, { path: pathname, issues: error.issues })
        sendJson(res, 400, { error: "Validation failed", details: error.issues }, origin)
        return
      }
      
      const message = error instanceof Error ? error.message : "Internal server error"
      const statusCode =
        message.includes("Missing bearer token") || message.includes("Malformed JWT") || message.includes("expired") || message.includes("Invalid JWT signature")
          ? 401
          : message === "Forbidden"
            ? 403
            : 500
      log(statusCode >= 500 ? "error" : "warn", "request.failed", baseContext, {
        path: pathname,
        status: statusCode,
        error: message,
      })
      sendJson(res, statusCode, { error: statusCode === 500 ? "Internal server error" : message }, origin)
    }
  })

  server.listen(config.port, () => {
    log("info", "server.started", { traceId: "startup", tenantId: null, actorId: null, role: null }, {
      port: config.port,
      tenant_mode: config.tenantMode,
    })
    
    // Mount background workers and WebSocket multiplexer
    globalOfacWorker.start()
    // Optional: Mount AISStream multiplexer if an API key exists
    const aisKey = process.env.VITE_AISSTREAM_KEY || "dummy"
    attachWebSocketMultiplexer(server, aisKey)
  })
}

void start()
