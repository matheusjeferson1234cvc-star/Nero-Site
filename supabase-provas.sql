create table if not exists public.nero_exam_snapshots (guild_id text primary key, snapshot jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table if not exists public.nero_exam_jobs (id uuid primary key default gen_random_uuid(), guild_id text not null, actor text not null, action text not null check(action in ('save','toggle','assign','grade','publish','config')), payload jsonb not null, status text not null default 'pending' check(status in ('pending','done','error')), error text, created_at timestamptz not null default now(), finished_at timestamptz);
create index if not exists nero_exam_jobs_guild_status_idx on public.nero_exam_jobs(guild_id,status,created_at);
alter table public.nero_exam_snapshots enable row level security;
alter table public.nero_exam_jobs enable row level security;
revoke all on public.nero_exam_snapshots,public.nero_exam_jobs from anon,authenticated;
grant select,insert,update,delete on public.nero_exam_snapshots,public.nero_exam_jobs to service_role;