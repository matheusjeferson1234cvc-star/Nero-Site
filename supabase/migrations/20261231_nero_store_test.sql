-- Carteira isolada de homologação. Nenhuma operação financeira real.
create table public.nero_store_wallets (
 discord_id text not null check (discord_id ~ '^[0-9]{17,20}$'),
 test_mode boolean not null default true check (test_mode),
 balance_cents bigint not null check (balance_cents >= 0),
 primary key (discord_id,test_mode)
);
create table public.nero_store_transactions (
 id uuid primary key default gen_random_uuid(),
 discord_id text not null, test_mode boolean not null default true check (test_mode),
 delta_cents bigint not null, idempotency_key text not null unique,
 created_at timestamptz not null default now(),
 foreign key (discord_id,test_mode) references public.nero_store_wallets
);
create table public.nero_store_payments (
 id uuid primary key, discord_id text not null, test_mode boolean not null default true check (test_mode),
 provider_id text unique, amount_cents integer not null check(amount_cents between 1000 and 1000000),
 status text not null default 'pending' check(status in ('pending','approved')),
 created_at timestamptz not null default now(),
 foreign key (discord_id,test_mode) references public.nero_store_wallets
);
create table public.nero_store_installations (
 id uuid primary key, discord_id text not null, test_mode boolean not null default true check (test_mode),
 guild_id text not null check(guild_id ~ '^[0-9]{17,20}$'),
 template text not null check(template in ('fac-coop','familia','pm','pc','bope','prf','hospital','comunidade')),
 price_cents integer not null check(price_cents=250),
 status text not null default 'running' check(status in ('running','completed','failed')),
 created_at timestamptz not null default now(),
 foreign key (discord_id,test_mode) references public.nero_store_wallets
);
create unique index nero_store_one_active on public.nero_store_installations(guild_id) where status='running';
alter table public.nero_store_wallets enable row level security;
alter table public.nero_store_transactions enable row level security;
alter table public.nero_store_payments enable row level security;
alter table public.nero_store_installations enable row level security;
revoke all on public.nero_store_wallets,public.nero_store_transactions,public.nero_store_payments,public.nero_store_installations from public,anon,authenticated;
grant select,insert,update on public.nero_store_wallets,public.nero_store_transactions,public.nero_store_payments,public.nero_store_installations to service_role;
create function public.nero_store_test_action(p_action text,p_user text,p_id uuid default null,p_amount integer default null,p_guild text default null,p_template text default null,p_provider text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.nero_store_wallets%rowtype; p public.nero_store_payments%rowtype; j public.nero_store_installations%rowtype;
begin
 if p_user is null or p_user !~ '^[0-9]{17,20}$' then raise exception 'invalid user'; end if;
 insert into public.nero_store_wallets(discord_id,test_mode,balance_cents) values(p_user,true,10000000000) on conflict do nothing;
 select * into w from public.nero_store_wallets where discord_id=p_user and test_mode for update;
 if p_action='balance' then return jsonb_build_object('balanceCents',w.balance_cents); end if;
 if p_id is null then raise exception 'invalid operation id'; end if;
 if p_action='payment_create' then
   insert into public.nero_store_payments(id,discord_id,amount_cents) values(p_id,p_user,p_amount) on conflict(id) do nothing;
   select * into p from public.nero_store_payments where id=p_id and discord_id=p_user;
   if not found or p.amount_cents<>p_amount then raise exception 'invalid payment'; end if;
   return to_jsonb(p);
 elsif p_action in ('payment_bind','payment_get','payment_credit') then
   select * into p from public.nero_store_payments where id=p_id and discord_id=p_user for update;
   if not found then raise exception 'invalid payment'; end if;
   if p_action='payment_get' then return to_jsonb(p); end if;
   if p_provider is null or p_provider !~ '^[0-9]{1,30}$' then raise exception 'invalid provider'; end if;
   if p.provider_id is not null and p.provider_id<>p_provider then raise exception 'provider conflict'; end if;
   if p_action='payment_bind' then
     update public.nero_store_payments set provider_id=p_provider where id=p_id returning * into p;
   else
     if p_amount is null or p_amount<>p.amount_cents then raise exception 'amount mismatch'; end if;
     if p.status='pending' then
       insert into public.nero_store_transactions(discord_id,delta_cents,idempotency_key) values(p_user,p.amount_cents,'pix:'||p_id);
       update public.nero_store_wallets set balance_cents=balance_cents+p.amount_cents where discord_id=p_user and test_mode;
       update public.nero_store_payments set provider_id=p_provider,status='approved' where id=p_id returning * into p;
     end if;
   end if;
   return to_jsonb(p);
 elsif p_action='install_begin' then
   select * into j from public.nero_store_installations where id=p_id;
   if found then
     if j.discord_id<>p_user or j.guild_id<>p_guild or j.template<>p_template then raise exception 'operation conflict'; end if;
     return jsonb_build_object('status',j.status,'start',false);
   end if;
   if w.balance_cents<250 then return jsonb_build_object('status','insufficient','start',false); end if;
   insert into public.nero_store_installations(id,discord_id,guild_id,template,price_cents) values(p_id,p_user,p_guild,p_template,250) on conflict do nothing returning * into j;
   if not found then return jsonb_build_object('status','busy','start',false); end if;
   update public.nero_store_wallets set balance_cents=balance_cents-250 where discord_id=p_user and test_mode;
   insert into public.nero_store_transactions(discord_id,delta_cents,idempotency_key) values(p_user,-250,'install:'||p_id);
   return jsonb_build_object('status','running','start',true);
 elsif p_action in ('install_complete','install_fail') then
   select * into j from public.nero_store_installations where id=p_id and discord_id=p_user for update;
   if not found then raise exception 'invalid installation'; end if;
   if j.status='running' then
     if p_action='install_fail' then
       insert into public.nero_store_transactions(discord_id,delta_cents,idempotency_key) values(p_user,j.price_cents,'refund:'||p_id);
       update public.nero_store_wallets set balance_cents=balance_cents+j.price_cents where discord_id=p_user and test_mode;
     end if;
     update public.nero_store_installations set status=case when p_action='install_complete' then 'completed' else 'failed' end where id=p_id returning * into j;
   end if;
   return jsonb_build_object('status',j.status);
 end if;
 raise exception 'invalid action';
end $$;
revoke all on function public.nero_store_test_action(text,text,uuid,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.nero_store_test_action(text,text,uuid,integer,text,text,text) to service_role;
