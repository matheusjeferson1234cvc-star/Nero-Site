-- Nero Bot • Sistema de Metas Diárias
alter table public.guild_settings
  add column if not exists meta_config jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'guild_settings_meta_config_object'
      and conrelid = 'public.guild_settings'::regclass
  ) then
    alter table public.guild_settings
      add constraint guild_settings_meta_config_object
      check (jsonb_typeof(meta_config) = 'object');
  end if;
end $$;

create table if not exists public.nero_meta_submissions (
  id uuid primary key default gen_random_uuid(),
  guild_id text not null references public.guild_settings(guild_id) on delete cascade,
  user_id text not null,
  display_name text not null check (char_length(display_name) between 1 and 90),
  rp_id text not null check (char_length(rp_id) between 1 and 80),
  quantity integer not null default 1 check (quantity between 1 and 99999),
  description text not null check (char_length(description) between 5 and 1500),
  evidence_url text not null,
  day date not null,
  submitted_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  rejection_reason text,
  review_channel_id text,
  review_message_id text,
  unique (guild_id,user_id,day)
);

alter table public.nero_meta_submissions
  add column if not exists quantity integer not null default 1 check (quantity between 1 and 99999),
  add column if not exists review_channel_id text,
  add column if not exists review_message_id text;

create index if not exists nero_meta_submissions_day_idx
  on public.nero_meta_submissions(guild_id,day,status);

alter table public.nero_meta_submissions enable row level security;
revoke all on public.nero_meta_submissions from anon, authenticated;
grant all on public.nero_meta_submissions to service_role;
