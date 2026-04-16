create extension if not exists pgcrypto;
create extension if not exists postgis;

create schema if not exists platform;
create schema if not exists authz;
create schema if not exists ingest;
create schema if not exists truth;
create schema if not exists intel;
create schema if not exists prov;
create schema if not exists detect;
create schema if not exists ops;
create schema if not exists audit;

create type platform.source_state as enum ('validated', 'degraded', 'simulated', 'unavailable');
create type platform.artifact_kind as enum ('raw_blob', 'raw_message', 'source_status', 'normalized_observation', 'identity_claim', 'fused_track', 'rule_execution', 'finding', 'alert', 'llm_summary', 'operator_action');
create type platform.tenant_mode as enum ('operational', 'training', 'test');
create type detect.finding_type as enum ('ais_gap', 'spoofing_suspected', 'loitering', 'eez_incursion', 'port_call_mismatch', 'rendezvous', 'speed_anomaly', 'course_anomaly', 'watchlist_match');
create type detect.severity as enum ('low', 'medium', 'high', 'critical');
create type ops.alert_status as enum ('open', 'acknowledged', 'escalated', 'resolved', 'suppressed');
create type prov.edge_type as enum ('derived_from', 'validated_by', 'matched_to', 'supersedes', 'supports', 'cited_by');

create table platform.tenants (
  tenant_id uuid primary key default gen_random_uuid(),
  tenant_name text not null unique,
  tenant_mode platform.tenant_mode not null default 'operational',
  classification text not null default 'restricted',
  allow_simulated boolean not null default false,
  created_at timestamptz not null default now()
);

create table platform.agencies (
  agency_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  agency_name text not null,
  agency_code text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, agency_code)
);

create table authz.users (
  user_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  external_subject text not null,
  display_name text not null,
  email text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (tenant_id, external_subject)
);

create table authz.roles (
  role_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  role_name text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, role_name)
);

create table authz.role_permissions (
  role_id uuid not null references authz.roles(role_id),
  permission_key text not null,
  primary key (role_id, permission_key)
);

create table authz.user_role_bindings (
  binding_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  user_id uuid not null references authz.users(user_id),
  role_id uuid not null references authz.roles(role_id),
  agency_id uuid references platform.agencies(agency_id),
  created_at timestamptz not null default now()
);

create table ingest.source_catalog (
  source_id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_type text not null,
  vendor text not null,
  modality text not null,
  created_at timestamptz not null default now(),
  unique (vendor, source_name)
);

create table ingest.source_instances (
  source_instance_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  source_id uuid not null references ingest.source_catalog(source_id),
  instance_name text not null,
  region_scope text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, instance_name)
);

create table ingest.ingestion_runs (
  ingestion_run_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  source_instance_id uuid not null references ingest.source_instances(source_instance_id),
  started_at timestamptz not null,
  ended_at timestamptz,
  run_status text not null,
  error_code text,
  error_detail jsonb,
  created_at timestamptz not null default now()
);

create table ingest.source_status_events (
  status_event_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  source_instance_id uuid not null references ingest.source_instances(source_instance_id),
  ingestion_run_id uuid references ingest.ingestion_runs(ingestion_run_id),
  state platform.source_state not null,
  status_reason text not null,
  observed_at timestamptz not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table ingest.raw_blobs (
  raw_blob_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  object_uri text not null,
  sha256 bytea not null,
  content_type text not null,
  byte_length bigint not null,
  encryption_key_id text,
  created_at timestamptz not null default now(),
  unique (tenant_id, sha256)
);

create table ingest.raw_messages (
  raw_message_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  source_instance_id uuid not null references ingest.source_instances(source_instance_id),
  ingestion_run_id uuid not null references ingest.ingestion_runs(ingestion_run_id),
  raw_blob_id uuid not null references ingest.raw_blobs(raw_blob_id),
  external_message_id text,
  source_state platform.source_state not null,
  event_time timestamptz not null,
  ingest_time timestamptz not null default now(),
  schema_version text not null,
  payload_hash bytea not null,
  signature_status text not null default 'unknown',
  mmsi bigint,
  imo bigint,
  callsign text,
  geom geometry(Point, 4326),
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, source_instance_id, payload_hash)
);

create index raw_messages_geom_gix on ingest.raw_messages using gist (geom);
create index raw_messages_event_time_idx on ingest.raw_messages (tenant_id, event_time desc);
create index source_status_events_time_idx on ingest.source_status_events (tenant_id, observed_at desc);

create table prov.artifacts (
  artifact_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_kind platform.artifact_kind not null,
  logical_key text not null,
  version_no integer not null,
  source_state platform.source_state not null,
  created_at timestamptz not null default now(),
  payload_hash bytea not null,
  schema_name text not null,
  classification text not null default 'restricted',
  raw_blob_id uuid references ingest.raw_blobs(raw_blob_id),
  supersedes_artifact_id uuid references prov.artifacts(artifact_id),
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, logical_key, version_no)
);

create table prov.transformation_runs (
  transformation_run_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  service_name text not null,
  service_version text not null,
  config_hash bytea not null,
  started_at timestamptz not null,
  finished_at timestamptz,
  outcome text not null,
  created_at timestamptz not null default now()
);

create table prov.artifact_edges (
  edge_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  parent_artifact_id uuid not null references prov.artifacts(artifact_id),
  child_artifact_id uuid not null references prov.artifacts(artifact_id),
  edge_type prov.edge_type not null,
  transformation_run_id uuid references prov.transformation_runs(transformation_run_id),
  created_at timestamptz not null default now(),
  unique (tenant_id, parent_artifact_id, child_artifact_id, edge_type)
);

create index artifact_edges_child_idx on prov.artifact_edges (tenant_id, child_artifact_id);
create index artifact_edges_parent_idx on prov.artifact_edges (tenant_id, parent_artifact_id);

create table truth.vessels (
  vessel_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  canonical_name text,
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  unique (tenant_id, vessel_id)
);

create table truth.vessel_identity_claims (
  vessel_identity_claim_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  vessel_id uuid not null references truth.vessels(vessel_id),
  claim_type text not null,
  claim_value text not null,
  confidence numeric(5,4) not null,
  asserted_at timestamptz not null,
  source_message_id uuid references ingest.raw_messages(raw_message_id)
);

create index vessel_identity_claims_lookup_idx on truth.vessel_identity_claims (tenant_id, claim_type, claim_value, asserted_at desc);

create table truth.observations (
  observation_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  vessel_id uuid references truth.vessels(vessel_id),
  source_instance_id uuid not null references ingest.source_instances(source_instance_id),
  source_message_id uuid not null references ingest.raw_messages(raw_message_id),
  observed_at timestamptz not null,
  ingested_at timestamptz not null default now(),
  source_state platform.source_state not null,
  geom geometry(Point, 4326) not null,
  sog_knots numeric(8,3),
  cog_deg numeric(7,3),
  heading_deg numeric(7,3),
  nav_status text,
  positional_accuracy_m numeric(10,2),
  freshness_ms bigint not null,
  extra jsonb not null default '{}'::jsonb
);

create index observations_geom_gix on truth.observations using gist (geom);
create index observations_vessel_time_idx on truth.observations (tenant_id, vessel_id, observed_at desc);
create index observations_source_time_idx on truth.observations (tenant_id, source_instance_id, observed_at desc);

create table truth.fused_tracks (
  fused_track_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  vessel_id uuid not null references truth.vessels(vessel_id),
  track_start timestamptz not null,
  track_end timestamptz not null,
  source_state platform.source_state not null,
  last_position geometry(Point, 4326) not null,
  last_speed_knots numeric(8,3),
  last_heading_deg numeric(7,3),
  quality_score numeric(5,4) not null,
  extra jsonb not null default '{}'::jsonb
);

create index fused_tracks_last_position_gix on truth.fused_tracks using gist (last_position);
create index fused_tracks_vessel_time_idx on truth.fused_tracks (tenant_id, vessel_id, track_end desc);

create table truth.track_points (
  track_point_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  fused_track_id uuid not null references truth.fused_tracks(fused_track_id),
  observation_id uuid not null references truth.observations(observation_id),
  observed_at timestamptz not null,
  geom geometry(Point, 4326) not null,
  point_rank integer not null,
  unique (fused_track_id, point_rank)
);

create index track_points_geom_gix on truth.track_points using gist (geom);
create index track_points_track_time_idx on truth.track_points (tenant_id, fused_track_id, observed_at);

create table intel.watchlist_sources (
  watchlist_source_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  source_name text not null,
  authority text not null,
  version_label text not null,
  effective_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table intel.watchlist_entities (
  watchlist_entity_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  watchlist_source_id uuid not null references intel.watchlist_sources(watchlist_source_id),
  entity_type text not null,
  primary_name text not null,
  entity_ref text,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table intel.watchlist_hits (
  watchlist_hit_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  vessel_id uuid not null references truth.vessels(vessel_id),
  watchlist_entity_id uuid not null references intel.watchlist_entities(watchlist_entity_id),
  matched_at timestamptz not null,
  match_basis text not null,
  confidence numeric(5,4) not null,
  source_state platform.source_state not null
);

create table detect.rule_catalog (
  rule_id uuid primary key default gen_random_uuid(),
  rule_key text not null unique,
  rule_name text not null,
  rule_version text not null,
  enabled boolean not null default true,
  description text not null
);

create table detect.rule_executions (
  rule_execution_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  transformation_run_id uuid not null references prov.transformation_runs(transformation_run_id),
  rule_id uuid not null references detect.rule_catalog(rule_id),
  vessel_id uuid references truth.vessels(vessel_id),
  window_start timestamptz not null,
  window_end timestamptz not null,
  execution_outcome text not null,
  created_at timestamptz not null default now()
);

create table detect.findings (
  finding_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  rule_execution_id uuid not null references detect.rule_executions(rule_execution_id),
  vessel_id uuid not null references truth.vessels(vessel_id),
  finding_type detect.finding_type not null,
  severity detect.severity not null,
  deterministic_score numeric(5,4) not null,
  confidence numeric(5,4) not null,
  source_state platform.source_state not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  geom geometry(Geometry, 4326),
  details jsonb not null default '{}'::jsonb
);

create index findings_geom_gix on detect.findings using gist (geom);
create index findings_vessel_time_idx on detect.findings (tenant_id, vessel_id, starts_at desc);
create index findings_type_severity_idx on detect.findings (tenant_id, finding_type, severity, starts_at desc);

create table ops.alerts (
  alert_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  finding_id uuid not null references detect.findings(finding_id),
  alert_key text not null,
  alert_status ops.alert_status not null default 'open',
  priority integer not null,
  confidence numeric(5,4) not null,
  data_freshness_ms bigint not null,
  source_state platform.source_state not null,
  opened_at timestamptz not null,
  closed_at timestamptz,
  assigned_to uuid references authz.users(user_id),
  unique (tenant_id, alert_key)
);

create table ops.alert_evidence (
  alert_id uuid not null references ops.alerts(alert_id),
  artifact_id uuid not null references prov.artifacts(artifact_id),
  evidence_role text not null,
  ordinal integer not null default 0,
  primary key (alert_id, artifact_id)
);

create table ops.cases (
  case_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  case_ref text not null,
  created_from_alert_id uuid references ops.alerts(alert_id),
  status text not null default 'open',
  created_at timestamptz not null default now(),
  unique (tenant_id, case_ref)
);

create table ops.llm_summaries (
  llm_summary_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null unique references prov.artifacts(artifact_id),
  alert_id uuid not null references ops.alerts(alert_id),
  model_name text not null,
  prompt_hash bytea not null,
  generated_at timestamptz not null default now(),
  grounded boolean not null default false,
  summary_text text not null
);

create table ops.llm_summary_citations (
  llm_summary_id uuid not null references ops.llm_summaries(llm_summary_id),
  cited_artifact_id uuid not null references prov.artifacts(artifact_id),
  start_char integer not null,
  end_char integer not null,
  primary key (llm_summary_id, cited_artifact_id, start_char, end_char)
);

create table audit.audit_events (
  audit_event_id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(tenant_id),
  actor_user_id uuid references authz.users(user_id),
  actor_service text,
  action_key text not null,
  target_artifact_id uuid references prov.artifacts(artifact_id),
  target_ref text,
  request_id text,
  occurred_at timestamptz not null,
  details jsonb not null default '{}'::jsonb
);

create index audit_events_time_idx on audit.audit_events (tenant_id, occurred_at desc);
create index audit_events_target_idx on audit.audit_events (tenant_id, target_artifact_id);

create table ops.operator_feedback (
  id uuid primary key default gen_random_uuid(),
  analyst_id uuid not null references authz.users(user_id),
  tenant_id uuid not null references platform.tenants(tenant_id),
  artifact_id uuid not null references prov.artifacts(artifact_id),
  alert_id uuid not null references ops.alerts(alert_id),
  outcome_label text not null check (outcome_label in ('TRUE_POSITIVE', 'FALSE_POSITIVE', 'ESCALATED', 'DISMISSED')),
  notes text not null,
  created_at timestamptz not null default now()
);

create table ops.replay_annotation (
  id uuid primary key default gen_random_uuid(),
  incident_id text not null,
  analyst_id uuid not null references authz.users(user_id),
  artifact_id uuid not null references prov.artifacts(artifact_id),
  note text not null,
  created_at timestamptz not null default now()
);

create or replace function prov_immutable_row_guard()
returns trigger
language plpgsql
as $$
begin
  raise exception 'immutable row';
end;
$$;

create or replace function detect_immutable_row_guard()
returns trigger
language plpgsql
as $$
begin
  raise exception 'immutable row';
end;
$$;

create or replace function audit_immutable_row_guard()
returns trigger
language plpgsql
as $$
begin
  raise exception 'immutable row';
end;
$$;

create or replace function audit_events_created_at_guard()
returns trigger
language plpgsql
as $$
begin
  if new.occurred_at is not null then
    raise exception 'created_at is server managed';
  end if;
  new.occurred_at := now();
  return new;
end;
$$;

create trigger prov_artifacts_immutable_guard
before update or delete on prov.artifacts
for each row execute function prov_immutable_row_guard();

create trigger detect_findings_immutable_guard
before update or delete on detect.findings
for each row execute function detect_immutable_row_guard();

create trigger audit_events_immutable_guard
before update or delete on audit.audit_events
for each row execute function audit_immutable_row_guard();

create trigger audit_events_created_at_guard
before insert on audit.audit_events
for each row execute function audit_events_created_at_guard();

alter table prov.artifacts enable row level security;
alter table truth.fused_tracks enable row level security;
alter table ops.alerts enable row level security;
alter table detect.findings enable row level security;
alter table audit.audit_events enable row level security;

create policy prov_artifacts_tenant_policy on prov.artifacts
using (tenant_id = current_setting('app.current_tenant_id')::uuid)
with check (tenant_id = current_setting('app.current_tenant_id')::uuid);

create policy truth_fused_tracks_tenant_policy on truth.fused_tracks
using (tenant_id = current_setting('app.current_tenant_id')::uuid)
with check (tenant_id = current_setting('app.current_tenant_id')::uuid);

create policy ops_alerts_tenant_policy on ops.alerts
using (tenant_id = current_setting('app.current_tenant_id')::uuid)
with check (tenant_id = current_setting('app.current_tenant_id')::uuid);

create policy detect_findings_tenant_policy on detect.findings
using (tenant_id = current_setting('app.current_tenant_id')::uuid)
with check (tenant_id = current_setting('app.current_tenant_id')::uuid);

create policy audit_events_tenant_policy on audit.audit_events
using (tenant_id = current_setting('app.current_tenant_id')::uuid)
with check (tenant_id = current_setting('app.current_tenant_id')::uuid);
