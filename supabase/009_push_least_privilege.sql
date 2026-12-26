begin;
-- The only credential the public-facing worker needs is a dedicated, random
-- 256-bit token stored in Vault. Invalid requests never access the queue.
create function jogador.require_push_worker(worker_token text)
returns void language plpgsql security definer set search_path='' as $$
declare expected_hash text;
begin
 if worker_token is null or worker_token !~ '^[0-9a-f]{64}$' then
   raise exception 'Não autorizado' using errcode='42501';
 end if;
 select case when count(*)=1 then min(encode(sha256(convert_to(decrypted_secret,'UTF8')),'hex')) end
 into expected_hash from vault.decrypted_secrets where name='jogador_push_cron';
 -- min returns text (hex); compare equivalent digests, never the clear token.
 if expected_hash is null or expected_hash <> encode(sha256(convert_to(worker_token,'UTF8')),'hex') then
   raise exception 'Não autorizado' using errcode='42501';
 end if;
end $$;
revoke all on function jogador.require_push_worker(text) from public,anon,authenticated;

create function public.push_claim_worker(worker_token text)
returns table(id uuid, endpoint text, p256dh text, auth_secret text, lease_id uuid, generation bigint)
language plpgsql security definer set search_path='' as $$
begin
 perform jogador.require_push_worker(worker_token);
 return query select * from public.push_claim();
end $$;
create function public.push_finish_worker(worker_token text, device_id uuid, token uuid, claimed_generation bigint, outcome text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform jogador.require_push_worker(worker_token);
 perform public.push_finish(device_id,token,claimed_generation,outcome);
end $$;
revoke all on function public.push_claim_worker(text) from public,anon,authenticated;
revoke all on function public.push_finish_worker(text,uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.push_claim_worker(text) to anon;
grant execute on function public.push_finish_worker(text,uuid,uuid,bigint,text) to anon;
notify pgrst,'reload schema';
commit;
