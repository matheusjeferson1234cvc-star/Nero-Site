-- NERO • Tipos de entrega e múltiplos registros de metas por dia
alter table public.nero_meta_submissions
  add column if not exists delivery_type text not null default 'Dinheiro sujo';

alter table public.nero_meta_submissions
  drop constraint if exists nero_meta_submissions_guild_id_user_id_day_key;

create unique index if not exists nero_meta_submissions_guild_user_day_type_uidx
  on public.nero_meta_submissions(guild_id,user_id,day,delivery_type);

create index if not exists nero_meta_submissions_delivery_type_idx
  on public.nero_meta_submissions(guild_id,day,delivery_type,status);
