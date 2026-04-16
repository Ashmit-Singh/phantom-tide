import type { IncomingMessage } from "node:http"
import type { AppConfig } from "../config.ts"
import { verifyJwtToken } from "../security/jwt.ts"
import type { AuthClaims, Role } from "../types.ts"

function getBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization
  if (!header) return null
  const [scheme, token] = header.split(" ")
  if (scheme !== "Bearer" || !token) return null
  return token
}

export function authenticateRequest(req: IncomingMessage, config: AppConfig): AuthClaims {
  const token = getBearerToken(req)
  if (!token) {
    throw new Error("Missing bearer token")
  }
  return verifyJwtToken(token, config.authPublicKeyPem)
}

export function assertRole(claims: AuthClaims, allowed: readonly Role[]) {
  if (!allowed.includes(claims.role)) {
    throw new Error("Forbidden")
  }
}
