import type { IncomingMessage, ServerResponse } from "node:http"
import { randomUUID, timingSafeEqual, createHmac } from "node:crypto"
import type { AppConfig } from "./config.ts"

export async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

export async function readJson<T>(req: IncomingMessage): Promise<T> {
  const body = await readBody(req)
  return JSON.parse(body.toString("utf8")) as T
}

export function sendJson(res: ServerResponse, statusCode: number, payload: unknown, origin?: string) {
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin)
    res.setHeader("Vary", "Origin")
  }
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" })
  res.end(JSON.stringify(payload))
}

export function sendText(res: ServerResponse, statusCode: number, payload: string, origin?: string) {
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin)
    res.setHeader("Vary", "Origin")
  }
  res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" })
  res.end(payload)
}

export function resolveAllowedOrigin(req: IncomingMessage, config: AppConfig): string | undefined {
  const origin = req.headers.origin
  if (!origin) return undefined
  return config.corsAllowedOrigins.includes(origin) ? origin : undefined
}

export function ensureCors(req: IncomingMessage, res: ServerResponse, config: AppConfig): string | undefined {
  const origin = resolveAllowedOrigin(req, config)
  if (req.method === "OPTIONS") {
    if (!origin) {
      res.writeHead(403)
      res.end()
      return undefined
    }
    res.setHeader("Access-Control-Allow-Origin", origin)
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Trace-Id")
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    res.writeHead(204)
    res.end()
  }
  return origin
}

export function traceIdFromRequest(req: IncomingMessage): string {
  const header = req.headers["x-trace-id"]
  if (typeof header === "string" && header.trim()) {
    return header
  }
  return randomUUID()
}

export function createBlobSignature(secret: string, artifactId: string, expiresAt: number): string {
  return createHmac("sha256", secret).update(`${artifactId}:${expiresAt}`).digest("hex")
}

export function verifyBlobSignature(secret: string, artifactId: string, expiresAt: number, signature: string): boolean {
  const expected = createBlobSignature(secret, artifactId, expiresAt)
  return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(signature, "utf8"))
}
