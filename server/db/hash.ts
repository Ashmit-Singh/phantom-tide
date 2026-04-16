import { createHash } from "node:crypto"

export function sha256Hex(input: Buffer | string): string {
  return createHash("sha256").update(input).digest("hex")
}

export function stableHash(value: unknown): string {
  return sha256Hex(Buffer.from(JSON.stringify(value), "utf8"))
}
