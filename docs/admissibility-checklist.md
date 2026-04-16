# Boarding Package Admissibility Checklist

- Every artifact entry uses a UUID generated server-side before downstream processing.
- Every artifact includes `sha256_hex`, `ingest_ts`, `source_feed`, and `tenant_id`.
- The package contains a signed RS256 envelope over the ordered artifact UUID list.
- The package contains a `chain_hash` that is the SHA-256 of the ordered artifact UUID list.
- Every raw blob URL is pre-signed and expires within 15 minutes.
- The package contains no browser-synthesized vessel state.
- The package cites only persisted artifacts retrievable by UUID.
- Replay and narrative outputs are explicitly marked non-authoritative relative to deterministic alert fields.
