begin;
-- Keep every existing like as a heart and preserve the original actor/post primary key.
alter table public.post_likes add column kind text not null default 'heart'
  check(kind in ('heart','fire','clap','laugh','wow','sad','football'));
grant update(kind) on public.post_likes to authenticated;
create policy update_own_reaction on public.post_likes for update to authenticated
  using(actor=auth.uid()) with check(actor=auth.uid());

-- The original trigger remains responsible for heart inserts only.
-- Emoji notifications are separate, so a reaction doesn't generate a duplicate like.
drop trigger like_notice on public.post_likes;
create trigger like_notice after insert on public.post_likes for each row
  when (new.kind='heart') execute function jogador.notify();

create function jogador.notify_reaction() returns trigger
language plpgsql security definer set search_path='' as $$
declare author_id uuid; club_id uuid; display_name text; glyph text;
begin
  if tg_op='UPDATE' and new.kind=old.kind then return new; end if;
  if tg_op='INSERT' and new.kind='heart' then return new; end if;
  select actor,publisher into author_id,club_id from public.posts where id=new.post;
  select name into display_name from public.profiles where id=new.actor;
  glyph:=case new.kind
    when 'heart' then '❤️' when 'fire' then '🔥' when 'clap' then '👏'
    when 'laugh' then '😂' when 'wow' then '😮' when 'sad' then '😢' when 'football' then '⚽'
  end;
  insert into public.notifications(target,body,path)
  select recipient, display_name||' reagiu '||glyph||' à sua publicação','/post/'||new.post
  from (
    select author_id as recipient where club_id is null
    union
    select owner_id from public.teams where id=club_id
    union
    select player from public.team_members where team=club_id and role='Capitão' and left_at is null
  ) recipients where recipient<>new.actor and recipient is not null;
  return new;
end $$;
revoke all on function jogador.notify_reaction() from public,anon,authenticated;
create trigger emoji_notice after insert or update of kind on public.post_likes
  for each row execute function jogador.notify_reaction();
notify pgrst,'reload schema';
commit;
