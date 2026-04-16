import { createPrivateKey, createPublicKey, randomUUID, sign, verify } from "node:crypto"
import type { AuthClaims, SignedEnvelope } from "../types.ts"

function decodeBase64Url(value: string): Buffer {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/")
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")
  return Buffer.from(padded, "base64")
}

function encodeBase64Url(buffer: Buffer): string {
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

function assertRs256Header(header: Record<string, unknown>) {
  if (header.alg !== "RS256" || header.typ !== "JWT") {
    throw new Error("Unsupported JWT header")
  }
}

export function verifyJwtToken(token: string, publicKeyPem: string): AuthClaims {
  const parts = token.split(".")
  if (parts.length !== 3) {
    throw new Error("Malformed JWT")
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts
  const header = JSON.parse(decodeBase64Url(encodedHeader).toString("utf8")) as Record<string, unknown>
  assertRs256Header(header)

  const signedData = Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8")
  const signature = decodeBase64Url(encodedSignature)
  const publicKey = createPublicKey(publicKeyPem)
  const valid = verify("RSA-SHA256", signedData, publicKey, signature)

  if (!valid) {
    throw new Error("Invalid JWT signature")
  }

  const payload = JSON.parse(decodeBase64Url(encodedPayload).toString("utf8")) as AuthClaims
  if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("JWT expired")
  }

  return payload
}

export function signJwtEnvelope<TPayload extends Record<string, unknown>>(
  payload: TPayload,
  privateKeyPem: string,
): SignedEnvelope<TPayload> {
  const nowSeconds = Math.floor(Date.now() / 1000)
  const header = { alg: "RS256", typ: "JWT" }
  const claims = {
    jti: randomUUID(),
    iat: nowSeconds,
    exp: nowSeconds + 900,
    ...payload,
  }
  const encodedHeader = encodeBase64Url(Buffer.from(JSON.stringify(header), "utf8"))
  const encodedPayload = encodeBase64Url(Buffer.from(JSON.stringify(claims), "utf8"))
  const signerKey = createPrivateKey(privateKeyPem)
  const signature = sign("RSA-SHA256", Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8"), signerKey)
  return {
    token: `${encodedHeader}.${encodedPayload}.${encodeBase64Url(signature)}`,
    payload,
  }
}
