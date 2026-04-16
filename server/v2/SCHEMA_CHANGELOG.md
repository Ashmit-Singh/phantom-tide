# Schema Changelog

## 2026-04-15

- Added `prov_immutable_row_guard` trigger function and `prov_artifacts_immutable_guard` trigger.
- Added `detect_immutable_row_guard` trigger function and `detect_findings_immutable_guard` trigger.
- Added `audit_immutable_row_guard` trigger function and `audit_events_immutable_guard` trigger.
- Added `audit_events_created_at_guard` trigger to reject caller-supplied timestamps.
- Added RLS enablement and tenant isolation policies for append-only operational tables.
