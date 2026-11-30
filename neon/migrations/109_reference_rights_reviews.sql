begin;
create table if not exists reference_rights_reviews (
  event_id uuid primary key,
  user_id uuid not null,
  recorded_by uuid not null,
  recorded_at timestamptz not null default now(),
  kind text not null check (kind in ('identity_requested', 'identity_verified', 'identity_rejected', 'rights_requested', 'rights_verified', 'rights_disputed')),
  case_ref text not null check (case_ref ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$'),
  job_id text,
  asset_id text,
  check (kind like 'identity_%' or job_id is not null or asset_id is not null)
);
create index if not exists reference_rights_reviews_user_idx on reference_rights_reviews (user_id, recorded_at desc);
alter table reference_rights_reviews enable row level security;
commit;
