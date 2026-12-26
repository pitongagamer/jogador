begin;
-- Keep notification history even if an author edits/removes/re-adds a mention.
-- Separate from public captions, inaccessible to app clients.
create table jogador.post_mention_notices (
  post_id uuid not null references public.posts(id) on delete cascade,
  target uuid not null references public.profiles(id) on delete cascade,
  primary key(post_id,target)
);
alter table jogador.post_mention_notices enable row level security;
revoke all on jogador.post_mention_notices from public,anon,authenticated;

create function jogador.notify_post_mentions() returns trigger
language plpgsql security definer set search_path='' as $$
declare remaining integer; sender_name text;
begin
  if tg_op='UPDATE' and new.caption is not distinct from old.caption then return new; end if;
  if position('@' in coalesce(new.caption,''))=0 then return new; end if;

  -- Serialize edits to one post via its row lock and cap lifetime recipients.
  select 10-count(*)::integer into remaining from jogador.post_mention_notices where post_id=new.id;
  if remaining<=0 then return new; end if;

  select coalesce(t.name,p.name,'Jogador') into sender_name
    from public.profiles p left join public.teams t on t.id=new.publisher where p.id=new.actor;

  with tokens as (
    select distinct m[2] as team_prefix,m[3] as handle
    from regexp_matches(lower(coalesce(new.caption,'')),
      '(^|[^[:alnum:]_@])@(time:)?([a-z0-9_-]{3,50})(?![[:alnum:]_-])','g') m
  ), recipients as (
    select p.id as target from tokens x join public.profiles p on p.username=x.handle
    where x.team_prefix is null
    union
    select t.owner_id from tokens x join public.teams t on t.slug=x.handle
    where x.team_prefix is not null or not exists(select from public.profiles p where p.username=x.handle)
    union
    select tm.player from tokens x join public.teams t on t.slug=x.handle
      join public.team_members tm on tm.team=t.id and tm.role='Capitão' and tm.left_at is null
    where x.team_prefix is not null or not exists(select from public.profiles p where p.username=x.handle)
  ), acquired as (
    insert into jogador.post_mention_notices(post_id,target)
      select new.id,r.target from recipients r where r.target<>new.actor
      and not exists(select from jogador.post_mention_notices h where h.post_id=new.id and h.target=r.target)
      order by r.target limit remaining on conflict do nothing returning target
  )
  insert into public.notifications(target,body,path)
    select target,left(coalesce(sender_name,'Jogador'),70)||' mencionou você ou seu time em uma publicação','/post/'||new.id::text from acquired;
  return new;
end $$;
revoke all on function jogador.notify_post_mentions() from public,anon,authenticated;
create trigger notify_post_mentions after insert or update of caption on public.posts
  for each row execute function jogador.notify_post_mentions();
notify pgrst,'reload schema';
commit;
