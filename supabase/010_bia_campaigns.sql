begin;
-- Add finite campaigns without replacing historic posts or the existing cron function signature.
alter table jogador.bia_settings
  add column interval_minutes integer not null default 1440 check(interval_minutes between 5 and 10080),
  add column post_count integer not null default 3 check(post_count between 1 and 100),
  add column published_count integer not null default 0 check(published_count >= 0 and published_count <= post_count),
  add column random_text boolean not null default false,
  add column stop_reason text;
update jogador.bia_settings set interval_minutes=interval_hours*60,post_count=cardinality(captions),
  published_count=case when enabled then least(cursor_index,cardinality(captions)) else 0 end;
alter table public.bia_test_posts add column manual_test boolean not null default false;

create table jogador.bia_caption_history (
  digest text primary key,
  first_used timestamptz not null default now()
);
alter table jogador.bia_caption_history enable row level security;
revoke all on jogador.bia_caption_history from public,anon,authenticated;

create function jogador.bia_text_digest(p_text text) returns text
language sql immutable set search_path='' as $$
  select md5(lower(regexp_replace(btrim(p_text),'[[:space:]]+',' ','g')))
$$;
revoke all on function jogador.bia_text_digest(text) from public,anon,authenticated;
-- Old versions permitted duplicates. Keep the first occurrence and count
-- the already-used portion of the active rotation, preserving next_run.
with distinct_legacy as (
  select distinct on (jogador.bia_text_digest(c)) c,ord,cfg.cursor_index
  from jogador.bia_settings cfg cross join lateral unnest(cfg.captions) with ordinality rows(c,ord)
  order by jogador.bia_text_digest(c),ord
), cleaned as (
  select array_agg(c order by ord) as captions,count(*) filter(where ord<=cursor_index)::integer used
  from distinct_legacy
)
update jogador.bia_settings cfg set captions=cleaned.captions,post_count=cardinality(cleaned.captions),
  cursor_index=case when cfg.enabled then cleaned.used else 0 end,
  published_count=case when cfg.enabled then cleaned.used else 0 end
from cleaned where cardinality(cleaned.captions)<cardinality(cfg.captions);
insert into jogador.bia_caption_history(digest,first_used)
  select jogador.bia_text_digest(caption),min(created)
  from public.bia_test_posts group by jogador.bia_text_digest(caption) on conflict do nothing;

-- 800 distinct curated combinations; no paid model, fabricated scores or individual claims.
create function jogador.bia_caption_pool() returns table(caption text)
language sql immutable set search_path='' as $$
  select a || ' ' || b || ' ' || c from
  unnest(array[
    'Oi, pessoal do futebol!', 'Fala, turma do Jogador!', 'Bora se preparar para a próxima partida?',
    'Dica rápida da Bia:', 'Para quem vive o futebol:', 'Vamos organizar o jogo?',
    'Mais uma dica de campo:', 'Antes de entrar em campo, fica a sugestão.',
    'Que tal melhorar a experiência do dia de jogo?', 'Quem gosta de futebol também gosta de organização!'
  ]) a cross join unnest(array[
    'Especifique sua posição preferida na ficha esportiva.',
    'Ao buscar atletas, experimente filtrar por cidade e distância.',
    'Combine horário e local da partida antes de enviar uma proposta.',
    'Esclareça se joga gratuitamente ou mediante um cachê por partida.',
    'Confira a disponibilidade dos atletas antes de montar o elenco.',
    'Use uma legenda clara para explicar o contexto de um lance.',
    'Mantenha sua ficha atualizada para facilitar o contato dos times.',
    'Seja respeitoso nos comentários, mesmo quando torcer por outro time.',
    'Ao gravar um lance, enquadre a jogada completa sempre que possível.',
    'Confirme os termos de uma proposta antes de aceitá-la.'
  ]) b cross join unnest(array[
    'Qual é a sua próxima meta no futebol?',
    'Organização ajuda todo mundo a aproveitar a partida.',
    'Pequenos cuidados fazem a diferença para o coletivo.',
    'Se fizer sentido para você, experimente no aplicativo.',
    'Compartilhe essa ideia com quem joga junto com você.',
    'O mais importante é respeitar colegas e adversários.',
    'Que tal colocar essa dica em prática no próximo jogo?',
    'Bom futebol e fair play sempre!'
  ]) c
$$;
revoke all on function jogador.bia_caption_pool() from public,anon,authenticated;

create or replace function jogador.bia_publish_due(p_now timestamptz default now(), p_manual boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
declare cfg jogador.bia_settings; idx integer; selected_caption text;
begin
  select * into cfg from jogador.bia_settings where singleton for update;
  if not p_manual then
    if not cfg.enabled or cfg.next_run is null or cfg.next_run > p_now then return false; end if;
    if cfg.published_count >= cfg.post_count then
      update jogador.bia_settings set enabled=false,next_run=null,stop_reason='quota' where singleton;
      return false;
    end if;
  end if;
  if cfg.random_text then
    select c.caption into selected_caption from jogador.bia_caption_pool() c
      where not exists (select 1 from jogador.bia_caption_history h where h.digest=jogador.bia_text_digest(c.caption))
      order by random() limit 1;
    if selected_caption is null then
      update jogador.bia_settings set enabled=false,next_run=null,stop_reason='exhausted' where singleton;
      return false;
    end if;
  else
    idx := case when p_manual then 1 else (cfg.cursor_index % cardinality(cfg.captions)) + 1 end;
    selected_caption := cfg.captions[idx];
  end if;
  if cfg.random_text or exists(select 1 from jogador.bia_caption_pool() p where jogador.bia_text_digest(p.caption)=jogador.bia_text_digest(selected_caption)) then
    insert into jogador.bia_caption_history(digest,first_used)
      values(jogador.bia_text_digest(selected_caption),p_now) on conflict do nothing;
  end if;
  insert into public.bia_test_posts(caption,media_kind,created,manual_test)
    values(selected_caption,cfg.media_kind,p_now,p_manual);
  if not p_manual then
    update jogador.bia_settings set
      cursor_index=coalesce(idx,cursor_index),
      last_run=p_now,published_count=published_count+1,
      enabled=(published_count+1 < post_count),
      next_run=case when published_count+1 < post_count then p_now+make_interval(mins=>interval_minutes) else null end,
      stop_reason=case when published_count+1 >= post_count then 'quota' else null end where singleton;
  end if;
  delete from public.bia_test_posts where id in (
    select id from public.bia_test_posts order by created desc,id desc offset 30
  );
  return true;
end $$;

create function public.bia_campaign_admin(p_action text default 'read', p_enabled boolean default null,
    p_interval_minutes integer default null,p_post_count integer default null,p_random_text boolean default null,
    p_captions text[] default null,p_media_kind text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg jogador.bia_settings; available_count integer; clean_captions text[]; manual_success boolean;
begin
  if not exists(select 1 from jogador.administrators where user_id=auth.uid()) then
    raise exception 'Apenas administradores podem gerenciar a Bia' using errcode='42501';
  end if;
  select * into cfg from jogador.bia_settings where singleton for update;
  select count(*) into available_count from jogador.bia_caption_pool() p
    where not exists(select 1 from jogador.bia_caption_history h where h.digest=jogador.bia_text_digest(p.caption));
  if p_action='save' then
    if p_enabled is null or p_interval_minutes is null or p_interval_minutes not between 5 and 10080
      or p_post_count is null or p_post_count not between 1 and 100 or p_random_text is null
      or p_media_kind is null or p_media_kind not in ('photo','video') then
        raise exception 'Configuração de Bia inválida. Use 5 minutos a 7 dias e 1 a 100 publicações.';
    end if;
    if not p_random_text then
      if p_captions is null or cardinality(p_captions) not between 1 and 12
        or exists(select 1 from unnest(p_captions) c where c is null or length(trim(c)) not between 1 and 1000) then
          raise exception 'Informe de 1 a 12 legendas manuais.';
      end if;
      select array_agg(trim(c)) into clean_captions from unnest(p_captions) c;
      if (select count(distinct jogador.bia_text_digest(c)) from unnest(clean_captions) c) <> cardinality(clean_captions) then
        raise exception 'As legendas manuais devem ser diferentes.';
      end if;
      if p_post_count>cardinality(clean_captions) then
        raise exception 'Informe uma legenda diferente para cada publicação planejada.';
      end if;
    elsif p_post_count>available_count then
      raise exception 'Restam apenas % textos inéditos disponíveis.',available_count;
    end if;
    update jogador.bia_settings set enabled=p_enabled,interval_minutes=p_interval_minutes,
      interval_hours=greatest(1,ceil(p_interval_minutes/60.0)::integer),
      post_count=p_post_count,published_count=0,random_text=p_random_text,
      captions=coalesce(clean_captions,cfg.captions),media_kind=p_media_kind,cursor_index=0,
      next_run=case when p_enabled then now()+make_interval(mins=>p_interval_minutes) else null end,
      stop_reason=case when p_enabled then null else 'paused' end where singleton;
  elsif p_action='pause' then
    update jogador.bia_settings set enabled=false,next_run=null,stop_reason='paused' where singleton and enabled;
  elsif p_action='resume' then
    if cfg.published_count>=cfg.post_count then raise exception 'Campanha concluída. Salve uma nova campanha.'; end if;
    if cfg.random_text and available_count<cfg.post_count-cfg.published_count then raise exception 'Textos inéditos insuficientes para retomar esta campanha.'; end if;
    update jogador.bia_settings set enabled=true,next_run=now()+make_interval(mins=>cfg.interval_minutes),stop_reason=null where singleton and not enabled;
  elsif p_action='publish' then
    manual_success:=jogador.bia_publish_due(now(),true);
  elsif p_action='clear' then
    update jogador.bia_settings set enabled=false,next_run=null,stop_reason='cleared' where singleton;
    delete from public.bia_test_posts;
  elsif p_action<>'read' then raise exception 'Ação desconhecida'; end if;
  select * into cfg from jogador.bia_settings where singleton;
  select count(*) into available_count from jogador.bia_caption_pool() p
    where not exists(select 1 from jogador.bia_caption_history h where h.digest=jogador.bia_text_digest(p.caption));
  return to_jsonb(cfg)||jsonb_build_object(
    'random_remaining',available_count,
    'manual_success',manual_success,
    'preview_caption',(select p.caption from jogador.bia_caption_pool() p
      where not exists(select 1 from jogador.bia_caption_history h where h.digest=jogador.bia_text_digest(p.caption)) order by p.caption limit 1));
end $$;
revoke all on function public.bia_campaign_admin(text,boolean,integer,integer,boolean,text[],text) from public,anon;
grant execute on function public.bia_campaign_admin(text,boolean,integer,integer,boolean,text[],text) to authenticated;

-- Keep an old frontend from bypassing the campaign limit during rollout.
create or replace function public.bia_admin(p_action text default 'read', p_enabled boolean default null,
    p_interval_hours integer default null, p_captions text[] default null,p_media_kind text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  return public.bia_campaign_admin(p_action,p_enabled,p_interval_hours*60,
    cardinality(p_captions),false,p_captions,p_media_kind);
end $$;
notify pgrst,'reload schema';
commit;
