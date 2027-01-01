create table public.nero_store_events (
 installation_id uuid not null references public.nero_store_installations(id),
 stage text not null check(stage in ('running','structure','modules','completed','failed','partial')),
 resources jsonb not null default '{}'::jsonb check(jsonb_typeof(resources)='object' and octet_length(resources::text)<=32000),
 created_at timestamptz not null default now(),
 primary key(installation_id,stage)
);
alter table public.nero_store_events enable row level security;
revoke all on public.nero_store_events from public,anon,authenticated,service_role;
grant select,insert on public.nero_store_events to service_role;

create function public.nero_store_record_status() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 insert into public.nero_store_events(installation_id,stage) values(new.id,new.status) on conflict do nothing;
 return new;
end $$;
revoke all on function public.nero_store_record_status() from public,anon,authenticated;
grant execute on function public.nero_store_record_status() to service_role;
create trigger nero_store_status after insert or update of status on public.nero_store_installations
 for each row when (new.test_mode) execute function public.nero_store_record_status();

create function public.nero_store_checkpoint(p_user text,p_id uuid,p_stage text,p_resources jsonb)
 returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_stage not in ('structure','modules','partial') then raise exception 'invalid stage'; end if;
 perform 1 from public.nero_store_installations where id=p_id and discord_id=p_user and test_mode and status='running' for update;
 if not found then raise exception 'inactive job'; end if;
 insert into public.nero_store_events(installation_id,stage,resources) values(p_id,p_stage,p_resources) on conflict do nothing;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.nero_store_checkpoint(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.nero_store_checkpoint(text,uuid,text,jsonb) to service_role;
