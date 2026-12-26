begin;
-- Only server-side functions expose these credentials. One pending signal per device.
create table jogador.push_devices(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.profiles(id) on delete cascade,
 endpoint text not null unique,
 p256dh text not null,
 auth_secret text not null,
 pending_at timestamptz,
 generation bigint not null default 0,
 lease_id uuid,
 lease_until timestamptz,
 retry_at timestamptz,
 attempts integer not null default 0,
 updated_at timestamptz not null default now()
);
alter table jogador.push_devices enable row level security;
revoke all on jogador.push_devices from public, anon, authenticated;
create index push_owner_idx on jogador.push_devices(owner);
create function public.push_device(action text, endpoint_url text, browser_key text default null, browser_auth text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); own_count integer;
begin
 if uid is null then raise exception 'Entre na sua conta' using errcode='42501'; end if;
 if action='remove' then
   delete from jogador.push_devices where owner=uid and endpoint=endpoint_url;
   return true;
 elsif action='check' then
   return exists(select 1 from jogador.push_devices where owner=uid and endpoint=endpoint_url);
 elsif action<>'register' then raise exception 'Ação inválida'; end if;
 if endpoint_url is null or length(endpoint_url)>2048 or endpoint_url !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)/[^[:space:]]+$'
   or browser_key is null or browser_key !~ '^[A-Za-z0-9_-]{87}$'
   or browser_auth is null or browser_auth !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'Assinatura inválida'; end if;
 perform 1 from public.profiles where id=uid for update;
 select count(*) into own_count from jogador.push_devices where owner=uid and endpoint<>endpoint_url;
 if own_count>=10 then raise exception 'Limite de dispositivos. Desative um dispositivo antes.'; end if;
 insert into jogador.push_devices(owner,endpoint,p256dh,auth_secret) values(uid,endpoint_url,browser_key,browser_auth)
 on conflict(endpoint) do update set owner=uid,p256dh=browser_key,auth_secret=browser_auth,
 pending_at=null,generation=0,lease_id=null,lease_until=null,retry_at=null,attempts=0,updated_at=now()
 where jogador.push_devices.owner=uid or (jogador.push_devices.p256dh=browser_key and jogador.push_devices.auth_secret=browser_auth);
 if not found then raise exception 'Assinatura inválida'; end if;
 return true;
end $$;
revoke all on function public.push_device(text,text,text,text) from public,anon;
grant execute on function public.push_device(text,text,text,text) to authenticated;

create function jogador.push_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update jogador.push_devices set pending_at=now(),generation=generation+1
 where owner=new.target;
 return new;
end $$;
revoke all on function jogador.push_notice() from public,anon,authenticated;
create trigger push_on_notice after insert on public.notifications for each row execute function jogador.push_notice();

create function public.push_claim()
returns table(id uuid,endpoint text,p256dh text,auth_secret text,lease_id uuid,generation bigint)
language sql security definer set search_path='' as $$
 update jogador.push_devices d set lease_id=gen_random_uuid(),lease_until=now()+interval '3 minutes'
 where d.id in (select a.id from jogador.push_devices a where a.pending_at >= now()-interval '1 day'
 and (a.lease_until is null or a.lease_until<now()) and (a.retry_at is null or a.retry_at<=now())
 order by a.pending_at limit 20 for update skip locked)
 returning d.id,d.endpoint,d.p256dh,d.auth_secret,d.lease_id,d.generation
$$;
create function public.push_finish(device_id uuid, token uuid, claimed_generation bigint, outcome text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if outcome='expired' then
   delete from jogador.push_devices where id=device_id and lease_id=token;
 elsif outcome='sent' then
   update jogador.push_devices set pending_at=case when generation=claimed_generation then null else pending_at end,
    attempts=0,retry_at=null,lease_id=null,lease_until=null where id=device_id and lease_id=token;
 elsif outcome='retry' then
   update jogador.push_devices set attempts=least(attempts+1,6),
    pending_at=case when attempts>=5 and generation=claimed_generation then null else pending_at end,
    retry_at=now()+make_interval(mins=>least(60, power(2,least(attempts,5))::integer)),
    lease_id=null,lease_until=null where id=device_id and lease_id=token;
 else raise exception 'Resultado inválido'; end if;
end $$;
revoke all on function public.push_claim() from public,anon,authenticated;
revoke all on function public.push_finish(uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.push_claim() to service_role;
grant execute on function public.push_finish(uuid,uuid,bigint,text) to service_role;
notify pgrst,'reload schema';
commit;
