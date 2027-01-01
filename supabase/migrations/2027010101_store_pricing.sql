alter table public.nero_store_payments
 drop constraint nero_store_payments_amount_cents_check,
 add constraint nero_store_payments_amount_cents_check check(amount_cents between 250 and 1000000),
 drop constraint nero_store_payments_status_check,
 add constraint nero_store_payments_status_check check(status in ('pending','approved','expired','cancelled'));
create or replace function public.nero_store_test_action(p_action text,p_user text,p_id uuid default null,p_amount integer default null,p_guild text default null,p_template text default null,p_provider text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.nero_store_wallets%rowtype; p public.nero_store_payments%rowtype; j public.nero_store_installations%rowtype;
begin
 if p_user is null or p_user !~ '^[0-9]{17,20}$' then raise exception 'invalid user'; end if;
 insert into public.nero_store_wallets(discord_id,test_mode,balance_cents) values(p_user,true,10000000000) on conflict do nothing;
 select * into w from public.nero_store_wallets where discord_id=p_user and test_mode for update;
 if p_action='balance' then return jsonb_build_object('balanceCents',w.balance_cents,'reservedCents',(select coalesce(sum(price_cents),0) from public.nero_store_installations where discord_id=p_user and test_mode and status='running')); end if;
 if p_action='overview' then
   return jsonb_build_object(
    'balanceCents',w.balance_cents,
    'refundedCents',(select coalesce(sum(delta_cents),0) from public.nero_store_transactions where discord_id=p_user and test_mode and idempotency_key like 'refund:%'),
    'recentPayments',(select jsonb_agg(r) from (select id,amount_cents,status,created_at from public.nero_store_payments where discord_id=p_user and test_mode order by created_at desc limit 10) r),
    'payments',(select jsonb_build_object('approved',count(*) filter(where status='approved'),'pending',count(*) filter(where status='pending'),'total',coalesce(sum(amount_cents) filter(where status='approved'),0)) from public.nero_store_payments where discord_id=p_user and test_mode),
    'jobs',(select jsonb_build_object('running',count(*) filter(where status='running'),'failed',count(*) filter(where status='failed'),'completed',count(*) filter(where status='completed')) from public.nero_store_installations where discord_id=p_user and test_mode),
    'errors',(select jsonb_agg(e) from (select guild_id,id,template from public.nero_store_installations where discord_id=p_user and test_mode and status='failed' order by created_at desc limit 3)e),
    'history',(select jsonb_agg(t) from (select created_at,delta_cents,idempotency_key from public.nero_store_transactions where discord_id=p_user and test_mode order by created_at desc limit 10)t)
   );
 end if;
 if p_id is null then raise exception 'invalid operation id'; end if;
 if p_action='payment_create' then
   insert into public.nero_store_payments(id,discord_id,amount_cents) values(p_id,p_user,p_amount) on conflict(id) do nothing;
   select * into p from public.nero_store_payments where id=p_id and discord_id=p_user;
   if not found or p.amount_cents<>p_amount then raise exception 'invalid payment'; end if;
   return to_jsonb(p);
 elsif p_action in ('payment_bind','payment_get','payment_credit','payment_expired','payment_cancelled') then
   select * into p from public.nero_store_payments where id=p_id and discord_id=p_user for update;
   if not found then raise exception 'invalid payment'; end if;
   if p_action='payment_get' then return to_jsonb(p); end if;
   if p_provider is null or p_provider !~ '^([0-9]{1,30}|ORD[A-Za-z0-9]{5,61})$' then raise exception 'invalid provider'; end if;
   if p.provider_id is not null and p.provider_id<>p_provider then raise exception 'provider conflict'; end if;
   if p_action in ('payment_expired','payment_cancelled') then
     if p.status='pending' then
      update public.nero_store_payments set status=substr(p_action,9),provider_id=p_provider where id=p_id returning * into p;
     end if;
   elsif p_action='payment_bind' then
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
