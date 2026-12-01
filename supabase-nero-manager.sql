create table if not exists public.nero_manager_credentials (
  digest text primary key check(digest ~ '^[a-f0-9]{64}$'),
  kind text not null check(kind in ('code','access')),
  user_id text not null check(user_id ~ '^[0-9]{15,25}$'),
  client_id text not null,
  guild_ids text[] not null check(cardinality(guild_ids) between 1 and 50),
  challenge text,
  redirect_uri text,
  expires_at timestamptz not null,
  used boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists nero_manager_credentials_expiry_idx on public.nero_manager_credentials(expires_at);
alter table public.nero_manager_credentials enable row level security;
revoke all on public.nero_manager_credentials from public,anon,authenticated;
grant select,insert,update,delete on public.nero_manager_credentials to service_role;