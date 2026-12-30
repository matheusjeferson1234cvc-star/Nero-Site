create table if not exists public.nero_module_snapshots (
 guild_id text primary key,
 snapshot jsonb not null,
 updated_at timestamptz not null default now()
);
create table if not exists public.nero_recruitment_templates (
 guild_id text not null,
 kind text not null check (kind in ('policia','organizacao')),
 config jsonb not null,
 updated_at timestamptz not null default now(),
 primary key (guild_id, kind)
);
alter table public.nero_module_snapshots enable row level security;
alter table public.nero_recruitment_templates enable row level security;
revoke all on public.nero_module_snapshots, public.nero_recruitment_templates,
 public.nero_registration_settings, public.nero_registration_records from anon, authenticated;

create table if not exists public.nero_update_settings (
 guild_id text primary key,
 channel_id text not null,
 updated_by text not null,
 updated_at timestamptz not null default now()
);
create table if not exists public.nero_update_posts (
 message_id text primary key,
 guild_id text not null,
 channel_id text not null,
 title text not null,
 body text not null,
 published_by text not null,
 published_at timestamptz not null default now()
);
create index if not exists nero_update_posts_recent on public.nero_update_posts(guild_id,published_at desc);
alter table public.nero_update_settings enable row level security;
alter table public.nero_update_posts enable row level security;
revoke all on public.nero_update_settings, public.nero_update_posts from anon, authenticated;

alter table public.guild_settings
 add column if not exists bot_config jsonb,
 add column if not exists bot_config_revision integer not null default 0,
 add column if not exists bot_config_applied_revision integer not null default 0,
 add column if not exists bot_config_applied_at timestamptz;
grant select, insert, update, delete on public.nero_module_snapshots, public.nero_recruitment_templates,
 public.nero_registration_settings, public.nero_registration_records,
 public.nero_update_settings, public.nero_update_posts to service_role;
