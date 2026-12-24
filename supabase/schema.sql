begin;
create table profiles(
 id uuid primary key references auth.users on delete cascade,
 username text unique not null check(username ~ '^[a-z0-9_]{3,30}$'),
 name text not null check(length(trim(name)) between 2 and 70),
 photo text not null check(photo<>''),city text not null check(trim(city)<>''),uf text not null check(uf ~ '^[A-Z]{2}$'),
 age int not null check(age between 13 and 100), height int not null check(height between 80 and 250),
 sport text not null check(sport<>''),pos text not null check(pos<>''),secondary text[] not null default '{}',
 dominant text not null check(dominant<>''),availability text not null check(availability<>''));
create table follows(actor uuid references profiles, target uuid references profiles,primary key(actor,target),check(actor<>target));
create table teams(id uuid default gen_random_uuid() primary key,slug text unique not null check(slug ~ '^[a-z0-9-]{3,50}$'),
 name text not null check(trim(name)<>''),badge text not null,city text not null,uf text not null,sport text not null,owner_id uuid not null references profiles);
create table team_members(id uuid primary key default gen_random_uuid(),team uuid not null references teams,player uuid not null references profiles,
 role text not null check(role in ('Capitão','Técnico','Atleta')),joined timestamptz default now(),left_at timestamptz);
create unique index one_active on team_members(player) where left_at is null;
create table team_challenges(id uuid primary key default gen_random_uuid(), home uuid not null references teams,away uuid not null references teams,
 turn uuid not null references teams, sport text not null,starts timestamptz not null,venue text not null check(trim(venue)<>''),kind text not null,notes text,
 status text default 'Pendente',check(home<>away and turn in(home,away)));
create table matches(id uuid primary key default gen_random_uuid(),challenge uuid unique not null references team_challenges,
 home_score int check(home_score>=0),away_score int check(away_score>=0),finished timestamptz);
create table match_stats(game uuid references matches,player uuid references profiles,team uuid not null references teams,
 present boolean not null,goals int not null check(goals between 0 and 200),assists int not null check(assists between 0 and 200),
 cards int not null check(cards between 0 and 3),mvp boolean not null,win boolean not null,primary key(game,player));
create table market_value_history(player uuid references profiles,game uuid references matches,delta int not null,created timestamptz default now(),primary key(player,game));
create table posts(id uuid default gen_random_uuid() primary key,actor uuid not null references profiles,media text not null,video boolean not null,
 caption text check(length(caption)<=2000),sport text,pos text,team uuid references teams,game uuid references matches,created timestamptz default now());
create table post_likes(actor uuid references profiles,post uuid references posts on delete cascade,primary key(actor,post));
create table saves(actor uuid references profiles,post uuid references posts on delete cascade,primary key(actor,post));
create table post_comments(id uuid primary key default gen_random_uuid(),actor uuid not null references profiles,post uuid not null references posts on delete cascade,
 body text not null check(length(trim(body)) between 1 and 600),created timestamptz default now());
create table conversations(id uuid primary key default gen_random_uuid(),a uuid references profiles,b uuid references profiles,team uuid unique references teams,game uuid unique references matches,
 unique(a,b),check((a is not null and b is not null and a<b and team is null and game is null) or (a is null and b is null and num_nonnulls(team,game)=1)));
create table messages(id uuid primary key default gen_random_uuid(),room uuid not null references conversations,actor uuid not null references profiles,
 body text check(length(body)<=3000),media text,created timestamptz default now(),check(coalesce(trim(body),'')<>'' or media is not null));
create table receipts(room uuid references conversations,actor uuid references profiles,seen timestamptz default now(),primary key(room,actor));
create table notifications(id uuid primary key default gen_random_uuid(),target uuid not null references profiles,body text not null,path text not null,created timestamptz default now(),seen boolean default false);
create index msg_time on messages(room,created);
create index news_time on notifications(target,created);
create index timeline on posts(created desc);
create index roster on team_members(team,player);
create index followers on follows(target);
create schema jogador;
revoke all on schema jogador from public;
grant usage on schema jogador to authenticated;
create function jogador.captain(t uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from teams where id=t and owner_id=auth.uid()) or exists(select from team_members where team=t and player=auth.uid() and left_at is null and role='Capitão')
$$;
create function jogador.member(t uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from team_members where team=t and player=auth.uid() and left_at is null)
$$;
create function jogador.access(r uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from conversations c left join matches m on m.id=c.game left join team_challenges h on h.id=m.challenge
 where c.id=r and (auth.uid() in(c.a,c.b) or jogador.member(c.team) or jogador.member(h.home) or jogador.member(h.away)))
$$;
do $$ declare t text;begin
 foreach t in array array['profiles','teams','team_members','team_challenges','matches','match_stats','market_value_history','posts','follows','post_comments','post_likes','saves','conversations','messages','receipts','notifications'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from anon,authenticated',t);
 execute format('grant select on %I to authenticated',t);
 if t not in ('saves','conversations','messages','receipts','notifications') then
 execute format('grant select on %I to anon',t);
 execute format('create policy visible on %I for select using(true)',t);
 end if;
 end loop;
 foreach t in array array['follows','post_comments','post_likes','saves','posts'] loop
 execute format('grant insert,delete on %I to authenticated',t);
 execute format('create policy own on %I for delete to authenticated using(actor=auth.uid())',t);
 if t<>'posts' then execute format('create policy add_own on %I for insert to authenticated with check(actor=auth.uid())',t); end if;
 end loop;
end $$;
create policy add_post on posts for insert to authenticated with check(actor=auth.uid() and split_part(media,'/',1)=auth.uid()::text and (team is null or jogador.member(team)) and (game is null or exists(select from matches m join team_challenges h on h.id=m.challenge where m.id=game and (jogador.member(h.home) or jogador.member(h.away)))));
grant insert,update on profiles to authenticated;
create policy mine on profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid() and split_part(photo,'/',1)=id::text);
create policy saved on saves for select to authenticated using(actor=auth.uid());
create policy inbox on conversations for select to authenticated using(jogador.access(id));
create policy chat on messages for select to authenticated using(jogador.access(room));
create policy read_receipts on receipts for select to authenticated using(jogador.access(room));
grant insert on messages to authenticated;
create policy send on messages for insert to authenticated with check(actor=auth.uid() and jogador.access(room) and (media is null or (split_part(media,'/',1)=room::text and split_part(media,'/',2)=auth.uid()::text)));
grant update(seen) on notifications to authenticated;
create policy notice on notifications for all to authenticated using(target=auth.uid()) with check(target=auth.uid());
create view athletes with(security_invoker=true) as
select p.*,coalesce((select sum(delta) from market_value_history where player=p.id),0)+1000 as worth,
(select count(*) from follows where target=p.id) followers,(select count(*) from follows where actor=p.id) following,
s.* from profiles p cross join lateral(select count(*) filter(where present) games,count(*) filter(where win) wins,coalesce(sum(goals),0) goals,coalesce(sum(assists),0) assists,coalesce(sum(cards),0) cards,
round(greatest(0,10-coalesce(avg(cards) filter(where present),0)*2),1) fair from match_stats where player=p.id)s;
grant select on athletes to anon,authenticated;
create function jogador.notify() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare p profiles; u uuid; begin
select * into p from profiles where id=new.actor;
if tg_table_name='follows' then
insert into notifications(target,body,path) values(new.target,p.name||' começou a seguir você','/atleta/'||p.username);
elsif tg_table_name='messages' then
insert into notifications(target,body,path) select x,p.name||' enviou uma mensagem','/mensagens/'||new.room from conversations c cross join lateral unnest(array[c.a,c.b]) x where c.id=new.room and x<>new.actor;
else
select actor into u from posts where id=new.post;
if u<>new.actor then insert into notifications(target,body,path) values(u,p.name||case when tg_table_name='post_likes' then ' curtiu sua publicação' else ' comentou na sua publicação' end,'/post/'||new.post);end if;
end if;return new;end $$;
create trigger follow_notice after insert on follows for each row execute function jogador.notify();
create trigger like_notice after insert on post_likes for each row execute function jogador.notify();
create trigger comment_notice after insert on post_comments for each row execute function jogador.notify();
create trigger message_notice after insert on messages for each row execute function jogador.notify();
create table invitations(team uuid references teams,player uuid references profiles,primary key(team,player));
alter table invitations enable row level security;
grant select on invitations to authenticated;
create policy invites on invitations for select to authenticated using(player=auth.uid() or jogador.captain(team));
create function action(op text,d jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); t uuid:=(d->>'team')::uuid; p uuid:=(d->>'player')::uuid; k uuid:=(d->>'id')::uuid;
 r uuid; h team_challenges; m matches; v jsonb; side uuid; a1 int; a2 int; ok bool; q teams;
begin
if not exists(select from profiles where id=u) then raise exception 'Complete seu perfil';end if;
if op='dm' and p<>u then
 insert into conversations(a,b) values(least(u,p),greatest(u,p)) on conflict(a,b) do update set a=excluded.a returning id into r;
elsif op='seen' and jogador.access(k) then
 insert into receipts(room,actor) values(k,u) on conflict(room,actor) do update set seen=now();
elsif op='team' then
 insert into teams(name,slug,badge,city,uf,sport,owner_id) values(d->>'name',d->>'slug',d->>'badge',d->>'city',d->>'uf',d->>'sport',u) returning id into r;
 insert into team_members(team,player,role) values(r,u,'Capitão');
 insert into conversations(team) values(r);
elsif op='join' and exists(select from invitations where team=t and player=u) then
 insert into team_members(team,player,role) values(t,u,'Atleta');
 delete from invitations where player=u and team=t;
elsif op='leave' and jogador.member(t) and not exists(select from teams where id=t and owner_id=u) then
 update team_members set left_at=now() where team=t and player=u and left_at is null;
elsif op in ('edit','invite','role','remove','challenge') and jogador.captain(t) then
 select * into strict q from teams where id=t;
 if op='edit' then
 update teams set name=d->>'name',badge=coalesce(d->>'badge',badge),city=d->>'city',uf=d->>'uf' where id=t;
 elsif op='invite' then
 insert into invitations values(t,p);
 insert into notifications(target,body,path) values(p,q.name||' convidou você para o elenco','/times/'||q.slug);
 elsif op='challenge' then
 if (d->>'starts')::timestamptz<=now() or not exists(select from teams where id=k and sport=q.sport) then raise exception 'Verifique a data e a modalidade'; end if;
 insert into team_challenges(home,away,turn,sport,starts,venue,kind,notes) values(t,k,k,q.sport,(d->>'starts')::timestamptz,d->>'venue',d->>'kind',d->>'notes') returning id into r;
 insert into notifications(target,body,path) select player,q.name||' enviou um desafio','/desafios' from team_members where team=k and role='Capitão' and left_at is null;
 elsif p<>q.owner_id then
 update team_members set left_at=case when op='remove' then now() end,role=case when op='role' then d->>'role' else role end where team=t and player=p and left_at is null;
 else raise exception 'Fundador protegido'; end if;
elsif op in ('Aceitar','Recusar','Contrapropor') then
 select * into strict h from team_challenges where id=k and status='Pendente' for update;
 if not jogador.captain(h.turn) then raise exception 'Aguarde o adversário';end if;
 if op='Contrapropor' then
 if (d->>'starts')::timestamptz<=now() then raise exception 'Escolha uma data futura';end if;
 update team_challenges set starts=(d->>'starts')::timestamptz,venue=d->>'venue',turn=case when h.turn=home then away else home end where id=k;
 else
 update team_challenges set status=case when op='Aceitar' then 'Aceito' else 'Recusado' end where id=k;
 if op='Aceitar' then
 if h.starts<=now() then raise exception 'Proponha um novo horário';end if;
 insert into matches(challenge) values(k) returning id into r;
 insert into conversations(game) values(r);
 end if;
 end if;
 insert into notifications(target,body,path) select player,case op when 'Aceitar' then 'Jogo confirmado' when 'Recusar' then 'Desafio recusado' else 'Nova contraproposta' end,'/desafios' from team_members where team in(h.home,h.away) and left_at is null and player<>u;
elsif op='finish' then
 select * into strict m from matches where id=k and finished is null for update;
 select * into strict h from team_challenges where id=m.challenge;
 if not (jogador.captain(h.home) or jogador.captain(h.away)) or h.starts>now() then raise exception 'Súmula indisponível';end if;
 a1:=(d->>'home')::int;a2:=(d->>'away')::int;
 if a1 is null or a2 is null or jsonb_typeof(d->'stats') is distinct from 'array' or jsonb_array_length(d->'stats')=0 then raise exception 'Súmula incompleta';end if;
 for v in select * from jsonb_array_elements(d->'stats') loop
 p:=(v->>'player')::uuid;
 select team into strict side from team_members where player=p and team in(h.home,h.away) and joined<=h.starts and (left_at is null or left_at>h.starts);
 ok:=(v->>'present')::boolean;
 insert into match_stats values(k,p,side,ok,case when ok then (v->>'goals')::int else 0 end,case when ok then (v->>'assists')::int else 0 end,case when ok then (v->>'cards')::int else 0 end,ok and (v->>'mvp')::boolean,ok and case when side=h.home then a1>a2 else a2>a1 end);
 end loop;
 if (select count(*) from match_stats where game=k and mvp)>1 or exists(select from match_stats where game=k group by team having greatest(sum(goals),sum(assists))>case when team=h.home then a1 else a2 end) then raise exception 'Confira o placar e escolha no máximo um MVP';end if;
 update matches set home_score=a1,away_score=a2,finished=now() where id=k;
 insert into market_value_history(player,game,delta) select player,k,case when present then 20+goals*50+assists*30+case when mvp then 100 else 0 end-cards*15 else -40 end from match_stats where game=k;
else raise exception 'Ação não autorizada'; end if;
return r;end $$;
revoke all on function action(text,jsonb) from public,anon;
grant execute on function action(text,jsonb) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('media','media',true,41943040,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']),
('chat','chat',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy upload on storage.objects for insert to authenticated with check(
(bucket_id='media' and split_part(name,'/',1)=auth.uid()::text) or
(bucket_id='chat' and split_part(name,'/',2)=auth.uid()::text and jogador.access(split_part(name,'/',1)::uuid)));
create policy private_media on storage.objects for select to authenticated using(bucket_id='chat' and jogador.access(split_part(name,'/',1)::uuid));
alter publication supabase_realtime add table messages,receipts,notifications,conversations,team_challenges,matches;
commit;
