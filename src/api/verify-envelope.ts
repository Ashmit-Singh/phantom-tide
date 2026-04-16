async function importPublicKey(pem: string) {
  const body = pem
    .replace(/-----BEGIN PUBLIC KEY-----/, "")
    .replace(/-----END PUBLIC KEY-----/, "")
    .replace(/\s+/g, "")
  const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
  return crypto.subtle.importKey(
    "spki",
    bytes.buffer,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["verify"],
  )
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/")
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

export async function verifySignedEnvelope(token: string, publicKeyPem: string) {
  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".")
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new Error("Malformed authoritative envelope")
  }

  const key = await importPublicKey(publicKeyPem)
  const signedData = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`)
  const signature = decodeBase64Url(encodedSignature)
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signedData)
}
