begin;
-- An athlete's market rating is published only while that athlete is Pro or
-- the system administrator. Guests may see the public rating of unlocked profiles.
create function jogador.market_unlocked(p_player uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from jogador.administrators a where a.user_id=p_player)
    or exists(select 1 from public.pro_orders o where o.player=p_player and o.paid)
$$;
revoke all on function jogador.market_unlocked(uuid) from public,anon,authenticated;
grant execute on function jogador.market_unlocked(uuid) to anon,authenticated;

-- The default public policy previously exposed everyone's detailed J$ history.
-- Preserve it for unlocked athletes only.
create policy market_pro_required on public.market_value_history
  as restrictive for select to anon,authenticated
  using(jogador.market_unlocked(player));

-- Preserve existing view column names, types, and order so dependent APIs stay
-- compatible. Append one entitlement flag and return NULL for locked values.
create or replace view public.athletes with(security_invoker=true) as
select p.id,p.username,p.name,p.photo,p.city,p.uf,p.age,p.height,p.sport,p.pos,
 p.secondary,p.dominant,p.availability,
 case when jogador.market_unlocked(p.id) then
   coalesce((select sum(delta) from public.market_value_history where player=p.id),0)+1000
 else null::bigint end as worth,
 (select count(*) from public.follows where target=p.id) followers,
 (select count(*) from public.follows where actor=p.id) following,
 s.*,
 jogador.market_unlocked(p.id) as market_unlocked
 from public.profiles p
 cross join lateral(
   select count(*) filter(where present) games,count(*) filter(where win) wins,
   coalesce(sum(goals),0) goals,coalesce(sum(assists),0) assists,
   coalesce(sum(cards),0) cards,round(greatest(0,10-coalesce(avg(cards) filter(where present),0)*2),1) fair
   from public.match_stats where player=p.id
 )s;
create or replace view public.player_directory with(security_invoker=true) as
select a.id,a.username,a.name,a.photo,a.city,a.uf,a.age,a.height,a.sport,a.pos,a.secondary,
 a.dominant,a.availability,a.worth,a.followers,a.following,a.games,a.wins,a.goals,
 a.assists,a.cards,a.fair,p.fee_cents,a.market_unlocked
from public.athletes a join public.profiles p on p.id=a.id;
notify pgrst,'reload schema';
commit;
