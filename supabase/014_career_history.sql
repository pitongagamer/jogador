begin;
-- Private tables, exposed only via narrowly scoped RPCs.
create table jogador.career_preferences (
  player uuid primary key references public.profiles(id) on delete cascade,
  is_public boolean not null default false
);
create table jogador.career_entries (
  id uuid primary key default gen_random_uuid(),
  player uuid not null references public.profiles(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  club_name text not null check(length(btrim(club_name)) between 2 and 100),
  season text check(length(btrim(season)) between 1 and 32),
  start_year int not null check(start_year between 1900 and 2100),
  start_month int check(start_month between 1 and 12),
  end_year int check(end_year between 1900 and 2100),
  end_month int check(end_month between 1 and 12),
  position text check(length(btrim(position)) between 1 and 60),
  games int check(games between 0 and 10000),
  goals int check(goals between 0 and 10000),
  assists int check(assists between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(end_year is not null or end_month is null),
  check(end_year is null or (end_year>=start_year and (end_year<>start_year or start_month is null or end_month is null or end_month>=start_month)))
);
create index career_entries_player_idx on jogador.career_entries(player,start_year desc,start_month desc);
alter table jogador.career_preferences enable row level security;
alter table jogador.career_entries enable row level security;
revoke all on jogador.career_preferences, jogador.career_entries from public,anon,authenticated;

-- Match the actual paid plan/ADM logic of public.my_plan, with target bound by RPC authorization.
create function jogador.career_entitled(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
select exists(select 1 from jogador.administrators where user_id=target)
 or exists(select 1 from public.pro_orders where player=target and paid)
$$;
revoke all on function jogador.career_entitled(uuid) from public,anon,authenticated;

create function public.career_history(p_player uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare own boolean := auth.uid() is not null and auth.uid()=p_player;
  visible boolean; manual_rows jsonb; verified_rows jsonb;
begin
  -- Do not reveal target billing status or private visibility to others.
  if p_player is null or not jogador.career_entitled(p_player) then
    return jsonb_build_object('available',false,'editable',false,'entries','[]'::jsonb,'registered','[]'::jsonb);
  end if;
  select is_public into visible from jogador.career_preferences where player=p_player;
  visible:=coalesce(visible,false);
  if not own and not visible then
    return jsonb_build_object('available',false,'editable',false,'entries','[]'::jsonb,'registered','[]'::jsonb);
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.start_year desc,r.start_month desc nulls last,r.created_at desc),'[]'::jsonb)
  into manual_rows from (
    select e.id,e.team_id,coalesce(t.name,e.club_name) club_name,t.slug team_slug,t.badge team_badge,
      e.season,e.start_year,e.start_month,e.end_year,e.end_month,e.position,e.games,e.goals,e.assists,e.created_at
    from jogador.career_entries e left join public.teams t on t.id=e.team_id where e.player=p_player
  ) r;
  -- Direct app records only; no invented statistics, market values, transfers or seasons.
  -- Recorded games are finalized matches in which the athlete was marked present, within that membership period.
  select coalesce(jsonb_agg(to_jsonb(r) order by r.joined desc),'[]'::jsonb)
  into verified_rows from (
    select m.id,m.team team_id,t.name club_name,t.slug team_slug,t.badge team_badge,m.role,m.joined,m.left_at,
      extract(year from m.joined)::integer start_year, extract(month from m.joined)::integer start_month,
      extract(year from m.left_at)::integer end_year, extract(month from m.left_at)::integer end_month,
      s.games,s.goals,s.assists
    from public.team_members m join public.teams t on t.id=m.team
    cross join lateral (
      select count(*)::integer games,coalesce(sum(ms.goals),0)::integer goals,coalesce(sum(ms.assists),0)::integer assists
      from public.match_stats ms join public.matches g on g.id=ms.game join public.team_challenges h on h.id=g.challenge
      where ms.player=p_player and ms.team=m.team and ms.present and g.finished is not null
        and h.starts>=m.joined and (m.left_at is null or h.starts<=m.left_at)
    ) s where m.player=p_player and m.joined is not null
  ) r;
  return jsonb_build_object('available',true,'editable',own,'is_public',case when own then visible else true end,
    'entries',manual_rows,'registered',verified_rows);
end $$;
revoke all on function public.career_history(uuid) from public,anon,authenticated;
grant execute on function public.career_history(uuid) to anon,authenticated;

create function public.career_manage(p_action text,p_entry uuid default null,p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); linked uuid; club text; sy int; sm int; ey int; em int; cy int:=extract(year from current_date)::int;
begin
 if uid is null or public.my_plan() not in ('PRO','ADM') then
   raise exception 'Histórico exclusivo Jogador Pro' using errcode='42501';
 end if;
 perform 1 from public.profiles where id=uid for update;
 if not found then raise exception 'Complete seu perfil primeiro'; end if;
 if p_action='visibility' then
   if jsonb_typeof(p_data->'public') is distinct from 'boolean' then raise exception 'Visibilidade inválida'; end if;
   insert into jogador.career_preferences(player,is_public) values(uid,(p_data->>'public')::boolean)
   on conflict(player) do update set is_public=excluded.is_public;
 elsif p_action='remove' then
   delete from jogador.career_entries where id=p_entry and player=uid;
   if not found then raise exception 'Período indisponível'; end if;
 elsif p_action in ('create','update') then
   if p_action='create' and (select count(*) from jogador.career_entries where player=uid)>=150 then
     raise exception 'Limite de 150 períodos de carreira';
   end if;
   linked := nullif(p_data->>'team_id','')::uuid;
   if linked is not null then
     select name into club from public.teams where id=linked;
     if not found then raise exception 'Clube não localizado'; end if;
   else club:=btrim(p_data->>'club_name'); end if;
   if club is null or length(club) not between 2 and 100 then raise exception 'Informe o clube (2 a 100 caracteres)'; end if;
   sy:=nullif(p_data->>'start_year','')::int; sm:=nullif(p_data->>'start_month','')::int;
   ey:=nullif(p_data->>'end_year','')::int; em:=nullif(p_data->>'end_month','')::int;
   if sy is null or sy not between 1900 and cy or (ey is not null and ey not between sy and cy) or
     (sm is not null and sm not between 1 and 12) or (em is not null and (ey is null or em not between 1 and 12)) or
     (sy=ey and em<sm) or (sy=cy and sm>extract(month from current_date)) or (ey=cy and em>extract(month from current_date))
   then raise exception 'Período inválido'; end if;
   if p_action='create' then
     insert into jogador.career_entries(player,team_id,club_name,season,start_year,start_month,end_year,end_month,position,games,goals,assists)
     values(uid,linked,club,nullif(btrim(p_data->>'season'),''),sy,sm,ey,em,nullif(btrim(p_data->>'position'),''),nullif(p_data->>'games','')::int,nullif(p_data->>'goals','')::int,nullif(p_data->>'assists','')::int);
   else
     update jogador.career_entries set team_id=linked,club_name=club,season=nullif(btrim(p_data->>'season'),''),
       start_year=sy,start_month=sm,end_year=ey,end_month=em,position=nullif(btrim(p_data->>'position'),''),
       games=nullif(p_data->>'games','')::int,goals=nullif(p_data->>'goals','')::int,assists=nullif(p_data->>'assists','')::int,updated_at=now()
     where id=p_entry and player=uid;
     if not found then raise exception 'Período indisponível'; end if;
   end if;
 else raise exception 'Ação inválida'; end if;
 return public.career_history(uid);
end $$;
revoke all on function public.career_manage(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.career_manage(text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
