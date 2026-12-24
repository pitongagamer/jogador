begin;
-- A club is its own public profile, not a duplicate personal profile.
create table public.team_follows (
  actor uuid not null references public.profiles on delete cascade,
  team uuid not null references public.teams on delete cascade,
  primary key(actor,team)
);
alter table public.team_follows enable row level security;
revoke all on public.team_follows from public,anon,authenticated;
grant select on public.team_follows to anon,authenticated;
grant insert,delete on public.team_follows to authenticated;
create policy team_follow_read on public.team_follows for select using(true);
create policy team_follow_add on public.team_follows for insert to authenticated with check(actor=auth.uid());
create policy team_follow_remove on public.team_follows for delete to authenticated using(actor=auth.uid());
create index team_follows_team on public.team_follows(team);
-- A new captain may administer existing club posts, but former captains may not.
drop policy own on public.posts;
drop policy keep_team_posts on public.posts;
create policy delete_post_owner on public.posts for delete to authenticated using(
  case when publisher is null then actor=auth.uid() else jogador.captain(publisher) end
);
notify pgrst,'reload schema';
commit;
