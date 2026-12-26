begin;

-- A virtual creator is NOT an Auth user or athlete. Keep her test posts separate.
create table jogador.bia_settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  interval_hours integer not null default 24 check(interval_hours between 1 and 168),
  captions text[] not null default array[
    'Treino de hoje! Já encontrou atletas disponíveis na sua região?',
    'Que tal atualizar sua ficha esportiva antes da próxima partida?',
    'Compartilhe seu melhor lance para inspirar outros jogadores!'
  ] check(cardinality(captions) between 1 and 12),
  media_kind text not null default 'photo' check(media_kind in ('photo','video')),
  next_run timestamptz,
  last_run timestamptz,
  cursor_index integer not null default 0
);
insert into jogador.bia_settings(singleton) values(true);
alter table jogador.bia_settings enable row level security;
revoke all on jogador.bia_settings from public,anon,authenticated;

create table public.bia_test_posts (
  id uuid primary key default gen_random_uuid(),
  caption text not null check(length(trim(caption)) between 1 and 1000),
  media_kind text not null check(media_kind in ('photo','video')),
  created timestamptz not null default now()
);
alter table public.bia_test_posts enable row level security;
revoke all on public.bia_test_posts from public,anon,authenticated;
grant select on public.bia_test_posts to anon,authenticated;
create policy bia_test_read on public.bia_test_posts for select using(true);
create index bia_test_posts_recent on public.bia_test_posts(created desc);

create function jogador.bia_publish_due(p_now timestamptz default now(), p_manual boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
declare cfg jogador.bia_settings; idx integer;
begin
  select * into cfg from jogador.bia_settings where singleton for update;
  if not p_manual and (not cfg.enabled or cfg.next_run is null or cfg.next_run > p_now) then return false; end if;
  idx := (cfg.cursor_index % cardinality(cfg.captions)) + 1;
  insert into public.bia_test_posts(caption,media_kind,created) values(cfg.captions[idx],cfg.media_kind,p_now);
  update jogador.bia_settings set cursor_index=idx, last_run=p_now,
    next_run=case when enabled then p_now+make_interval(hours=>interval_hours) else null end where singleton;
  -- Bound storage; prevent a long-running demo from accumulating indefinitely.
  delete from public.bia_test_posts where id in (
    select id from public.bia_test_posts order by created desc,id desc offset 30
  );
  return true;
end $$;
revoke all on function jogador.bia_publish_due(timestamptz,boolean) from public,anon,authenticated;

create function public.bia_admin(p_action text default 'read', p_enabled boolean default null,
    p_interval_hours integer default null, p_captions text[] default null, p_media_kind text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg jogador.bia_settings;
begin
  if not exists(select 1 from jogador.administrators where user_id=auth.uid()) then raise exception 'Apenas administradores podem gerenciar a Bia' using errcode='42501'; end if;
  if p_action='save' then
    if p_enabled is null or p_interval_hours is null or p_interval_hours not between 1 and 168
      or p_captions is null or cardinality(p_captions) not between 1 and 12
      or exists(select 1 from unnest(p_captions) c where c is null or length(trim(c)) not between 1 and 1000)
      or p_media_kind is null or p_media_kind not in ('photo','video') then raise exception 'Configuração de Bia inválida'; end if;
    update jogador.bia_settings set enabled=p_enabled, interval_hours=p_interval_hours, captions=p_captions,
      media_kind=p_media_kind, cursor_index=0, next_run=case when p_enabled then now()+make_interval(hours=>p_interval_hours) else null end where singleton;
  elsif p_action='publish' then
    perform jogador.bia_publish_due(now(),true);
  elsif p_action='clear' then
    update jogador.bia_settings set enabled=false,next_run=null,cursor_index=0,last_run=null where singleton;
    delete from public.bia_test_posts;
  elsif p_action<>'read' then raise exception 'Ação desconhecida'; end if;
  select * into cfg from jogador.bia_settings where singleton;
  return to_jsonb(cfg);
end $$;
revoke all on function public.bia_admin(text,boolean,integer,text[],text) from public,anon;
grant execute on function public.bia_admin(text,boolean,integer,text[],text) to authenticated;
notify pgrst,'reload schema';
commit;
