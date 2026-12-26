begin;

-- Stories stay separate from permanent feed posts, with a server-set 24h lifetime.
create table public.stories(
  id uuid primary key default gen_random_uuid(),
  actor uuid not null references public.profiles(id) on delete cascade,
  publisher uuid references public.teams(id) on delete cascade,
  media text unique not null check(length(media) between 1 and 180),
  video boolean not null,
  caption text not null default '' check(length(caption)<=500),
  audience text not null default 'public' check(audience in ('public','followers')),
  created timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '24 hours'),
  check(expires_at=created+interval '24 hours')
);
create index stories_active on public.stories(expires_at,created);
create index stories_actor_created on public.stories(actor,created);
create table public.story_views(
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key(story_id,viewer)
);
create index story_views_viewer on public.story_views(viewer,story_id);

alter table public.stories enable row level security;
alter table public.story_views enable row level security;
revoke all on public.stories,public.story_views from public,anon,authenticated;
grant select,delete on public.stories to authenticated;
grant insert(actor,publisher,media,video,caption,audience) on public.stories to authenticated;
grant select on public.story_views to authenticated;
grant insert(story_id,viewer) on public.story_views to authenticated;

create function jogador.story_owner(p_actor uuid,p_publisher uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select case when p_publisher is null then p_actor=auth.uid() else jogador.captain(p_publisher) end
$$;
revoke all on function jogador.story_owner(uuid,uuid) from public,anon;
grant execute on function jogador.story_owner(uuid,uuid) to authenticated;

create function jogador.story_audience_allowed(p_actor uuid,p_publisher uuid,p_audience text,p_expires_at timestamptz) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and p_expires_at>now() and (
    jogador.story_owner(p_actor,p_publisher) or p_audience='public'
    or (p_publisher is null and exists(select 1 from public.follows f where f.actor=auth.uid() and f.target=p_actor))
    or (p_publisher is not null and exists(select 1 from public.team_follows f where f.actor=auth.uid() and f.team=p_publisher))
  )
$$;
revoke all on function jogador.story_audience_allowed(uuid,uuid,text,timestamptz) from public,anon;
grant execute on function jogador.story_audience_allowed(uuid,uuid,text,timestamptz) to authenticated;

create function jogador.can_read_story(p_story uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.stories s where s.id=p_story
    and jogador.story_audience_allowed(s.actor,s.publisher,s.audience,s.expires_at))
$$;
revoke all on function jogador.can_read_story(uuid) from public,anon;
grant execute on function jogador.can_read_story(uuid) to authenticated;

create function jogador.can_manage_story(p_story uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.stories s where s.id=p_story
    and s.expires_at>now() and jogador.story_owner(s.actor,s.publisher))
$$;
revoke all on function jogador.can_manage_story(uuid) from public,anon;
grant execute on function jogador.can_manage_story(uuid) to authenticated;

create policy story_read on public.stories for select to authenticated using(jogador.story_audience_allowed(actor,publisher,audience,expires_at));
create policy story_create on public.stories for insert to authenticated with check(
  actor=auth.uid() and (publisher is null or jogador.captain(publisher))
  and split_part(media,'/',1)=auth.uid()::text
);
create policy story_delete on public.stories for delete to authenticated using(jogador.can_manage_story(id));
create policy story_views_read on public.story_views for select to authenticated using(
  jogador.can_read_story(story_id) and (viewer=auth.uid() or jogador.can_manage_story(story_id))
);
create policy story_views_insert on public.story_views for insert to authenticated with check(
  viewer=auth.uid() and jogador.can_read_story(story_id) and not jogador.can_manage_story(story_id)
);

-- Private media: do not reuse the permanent public media bucket. Direct links
-- are signed only for authorized viewers while the underlying story is active.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('stories','stories',false,41943040,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']);

create function jogador.story_media_visible(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.stories s where s.media=p_path and jogador.can_read_story(s.id))
$$;
revoke all on function jogador.story_media_visible(text) from public,anon;
grant execute on function jogador.story_media_visible(text) to authenticated;
create policy story_media_upload on storage.objects for insert to authenticated with check(
  bucket_id='stories' and split_part(name,'/',1)=auth.uid()::text and exists(select 1 from public.profiles p where p.id=auth.uid())
);
-- Uploaders can manage their own files (including failed/expired uploads);
-- others can only obtain an active authorized story. No public access.
create policy story_media_read on storage.objects for select to authenticated using(
  bucket_id='stories' and (split_part(name,'/',1)=auth.uid()::text or jogador.story_media_visible(name))
);
create policy story_media_delete on storage.objects for delete to authenticated using(
  bucket_id='stories' and split_part(name,'/',1)=auth.uid()::text
);
create function jogador.validate_story() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.actor is distinct from auth.uid() or (new.publisher is not null and not jogador.captain(new.publisher)) then
    raise exception 'Sem autorização para publicar este story';
  end if;
  if split_part(new.media,'/',1) is distinct from auth.uid()::text
    or not exists(select 1 from storage.objects o where o.bucket_id='stories' and o.name=new.media) then
    raise exception 'Mídia do story não foi enviada';
  end if;
  -- Serialize the active-item limit per actor, including concurrent requests.
  perform 1 from public.profiles where id=new.actor for update;
  if (select count(*) from public.stories s where s.actor=new.actor and s.expires_at>now())>=20 then
    raise exception 'Limite de 20 stories ativos';
  end if;
  new.created:=now();
  new.expires_at:=new.created+interval '24 hours';
  return new;
end $$;
revoke all on function jogador.validate_story() from public,anon,authenticated;
create trigger story_validate before insert on public.stories for each row execute function jogador.validate_story();
notify pgrst,'reload schema';
commit;
