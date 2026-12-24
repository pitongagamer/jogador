begin;

alter table public.profiles add column fee_cents integer check(fee_cents between 0 and 99999999);
create view public.player_directory with(security_invoker=true) as
select a.*,p.fee_cents from public.athletes a join public.profiles p on p.id=a.id;
grant select on public.player_directory to anon,authenticated;

alter table public.invitations add column fee_cents integer, add column offered_until date, add column terms text check(length(terms)<=500);
create table public.agreed_fees(
 membership uuid primary key references public.team_members,
 fee_cents integer, terms text, agreed_at timestamptz default now()
);
alter table public.agreed_fees enable row level security;
revoke all on public.agreed_fees from public,anon,authenticated;
grant select on public.agreed_fees to authenticated;
create policy read_deal on public.agreed_fees for select to authenticated using (
 exists(select from public.team_members m where m.id=membership and (m.player=auth.uid() or jogador.captain(m.team)))
);

-- Preserve the original transaction for unrelated actions and existing invitations.
alter function public.action(text,jsonb) set schema jogador;
revoke all on function jogador.action(text,jsonb) from public,anon,authenticated;
create function public.action(op text,d jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t uuid:=(d->>'team')::uuid; p uuid:=(d->>'player')::uuid;
 offer public.invitations; m uuid; amount integer; finish date:=(d->>'until')::date;
begin
 if u is null then raise exception 'Entre novamente';end if;
 if op='invite' then
  if not jogador.captain(t) then raise exception 'Somente capitães podem propor um contrato';end if;
  select fee_cents into strict amount from public.profiles where id=p for update;
  if exists(select from public.team_members where player=p and left_at is null) then raise exception 'Atleta já tem time';end if;
  if amount is distinct from (d->>'fee')::integer then raise exception 'O preço mudou. Atualize a ficha antes de propor.';end if;
  if finish<(now() at time zone 'America/Sao_Paulo')::date then raise exception 'Selecione uma data futura';end if;
  insert into public.invitations(team,player,fee_cents,offered_until,terms) values(t,p,amount,finish,d->>'terms');
  insert into public.notifications(target,body,path) select p,name||' enviou uma proposta','/propostas' from public.teams where id=t;
 elsif op='join' or op='decline' then
  perform 1 from public.profiles where id=u for update;
  select * into strict offer from public.invitations where team=t and player=u for update;
  if op='join' then
   if offer.offered_until<(now() at time zone 'America/Sao_Paulo')::date then raise exception 'Esta proposta venceu';end if;
   insert into public.team_members(team,player,role,contract_until) values(t,u,'Atleta',offer.offered_until) returning id into m;
   insert into public.agreed_fees(membership,fee_cents,terms) values(m,offer.fee_cents,offer.terms);
   delete from public.invitations where player=u;
  else delete from public.invitations where player=u and team=t;end if;
  insert into public.notifications(target,body,path)
   select a.player,b.name||case when op='join' then ' aceitou a proposta' else ' recusou a proposta' end,'/times/'||q.slug
   from public.team_members a join public.teams q on q.id=a.team join public.profiles b on b.id=u
   where a.team=t and a.role='Capitão' and a.left_at is null;
 elsif op='withdraw' and jogador.captain(t) then
  delete from public.invitations where team=t and player=p;
 else return jogador.action(op,d);
 end if;
 return m;
end $$;
revoke all on function public.action(text,jsonb) from public,anon;
grant execute on function public.action(text,jsonb) to authenticated;

alter table public.posts add column publisher uuid references public.teams,
 add column slides jsonb not null default '[]',
 add column design jsonb not null default '{}',
 add column soundtrack text,
 add column edited_at timestamptz,
 add constraint slide_limit check(jsonb_typeof(slides)='array' and jsonb_array_length(slides)<=5 and length(slides::text)<3000),
 add constraint design_limit check(jsonb_typeof(design)='object' and length(design::text)<=2000);

create function jogador.check_post() returns trigger language plpgsql security definer set search_path='' as $$
declare slide jsonb; u uuid:=auth.uid();
begin
 if new.publisher is not null and (not jogador.captain(new.publisher) or new.team is distinct from new.publisher) then raise exception 'Somente o capitão pode publicar pelo time';end if;
 if tg_op='UPDATE' then
  new.edited_at=now();
  if new.actor<>old.actor or new.publisher is distinct from old.publisher then raise exception 'Autoria fixa';end if;
 end if;
 if new.team is not null and (tg_op='INSERT' or new.team is distinct from old.team) and not jogador.member(new.team) then raise exception 'Time inválido';end if;
 if new.game is not null and (tg_op='INSERT' or new.game is distinct from old.game) and not exists(
  select from public.matches m join public.team_challenges h on h.id=m.challenge where m.id=new.game and (jogador.member(h.home) or jogador.member(h.away))) then raise exception 'Partida inválida';end if;
 if (tg_op='INSERT' or new.media<>old.media) and split_part(new.media,'/',1)<>u::text then raise exception 'Mídia inválida';end if;
 if new.soundtrack is not null and (tg_op='INSERT' or new.soundtrack is distinct from old.soundtrack) and split_part(new.soundtrack,'/',1)<>u::text then raise exception 'Áudio inválido';end if;
 for slide in select value from jsonb_array_elements(new.slides) loop
  if jsonb_typeof(slide->'video') is distinct from 'boolean' or jsonb_typeof(slide->'media') is distinct from 'string' or
  (split_part(slide->>'media','/',1) is distinct from u::text and (tg_op='INSERT' or not(old.slides @> jsonb_build_array(slide)))) then raise exception 'Slide inválido';end if;
 end loop;
 return new;
end $$;
create trigger check_publication before insert or update on public.posts for each row execute function jogador.check_post();
grant update(media,video,slides,design,soundtrack,caption,team,game) on public.posts to authenticated;
create policy edit_author on public.posts for update to authenticated
 using (case when publisher is null then actor=auth.uid() else jogador.captain(publisher) end)
 with check (case when publisher is null then actor=auth.uid() else jogador.captain(publisher) end);
-- The existing owner policy is restricted for a former captain.
create policy keep_team_posts on public.posts as restrictive for delete to authenticated using(publisher is null or jogador.captain(publisher));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('tracks','tracks',true,12582912,array['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/x-wav','audio/webm','audio/aac']);
create policy upload_tracks on storage.objects for insert to authenticated with check(bucket_id='tracks' and split_part(name,'/',1)=auth.uid()::text and exists(select from public.profiles where id=auth.uid()));
notify pgrst,'reload schema';
commit;
