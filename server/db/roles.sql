create role app_rw nologin;
create role app_admin nologin;

grant usage on schema platform, authz, ingest, truth, intel, prov, detect, ops, audit to app_rw;
grant select on platform.tenants to app_rw;
grant insert on prov.artifacts, detect.findings, audit.audit_events to app_rw;
grant insert on ingest.raw_messages, truth.observations, truth.fused_tracks, ops.alerts, ops.alert_evidence to app_rw;
grant insert on ops.operator_feedback, ops.replay_annotations to app_rw;

grant usage on schema platform, authz, ingest, truth, intel, prov, detect, ops, audit to app_admin;
grant all privileges on all tables in schema platform, authz, ingest, truth, intel, prov, detect, ops, audit to app_admin;

comment on role app_rw is 'Application runtime role. INSERT only on append-only operational tables; no UPDATE or DELETE.';
comment on role app_admin is 'Migration-only admin role. Never used by application code.';
