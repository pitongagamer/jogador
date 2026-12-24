begin;
-- Atribuição de administrador por UUID, apenas no painel privado.
create table jogador.administrators (
 user_id uuid primary key references auth.users(id) on delete cascade
);
alter table jogador.administrators enable row level security;
revoke all on jogador.administrators from public,anon,authenticated;
create table public.pro_orders(
 id uuid primary key default gen_random_uuid(),
 player uuid not null unique references public.profiles(id),
 created_at timestamptz not null default now(),
 checkout_url text,
 expires_at timestamptz,
 payment_id text unique,
 payment_updated timestamptz,
 paid boolean not null default false,
 check(not paid or (payment_id is not null and payment_updated is not null))
);
alter table public.pro_orders enable row level security;
revoke all on public.pro_orders from public,anon,authenticated;
grant select,insert,update on public.pro_orders to service_role;

create function public.my_plan() returns text language sql stable security definer set search_path='' as $$
 select case when exists(select from jogador.administrators where user_id=auth.uid()) then 'ADM'
 when exists(select from public.pro_orders where player=auth.uid() and paid) then 'PRO' else 'FREE' end
$$;
revoke all on function public.my_plan() from public,anon;
grant execute on function public.my_plan() to authenticated;
create function jogador.pro_gate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.owner_id is distinct from auth.uid() or public.my_plan() not in ('ADM','PRO') then
 raise exception 'Para criar um time, ative o Jogador Pro.';end if;
 if new.slug='novo' then raise exception 'Escolha outro endereço.';end if;
 return new;
end $$;
create trigger require_pro before insert on public.teams for each row execute function jogador.pro_gate();

alter table public.profiles add constraint football_profile check(
 sport in ('Futebol','Futsal','Futebol society') and pos in ('Goleiro','Zagueiro','Lateral esquerdo','Lateral direito','Volante','Meia','Ponta esquerda','Ponta direita','Atacante','Fixo','Ala','Pivô')
 and secondary <@ array['Goleiro','Zagueiro','Lateral esquerdo','Lateral direito','Volante','Meia','Ponta esquerda','Ponta direita','Atacante','Fixo','Ala','Pivô']::text[]
 and not(pos=any(secondary)) and cardinality(secondary)<=11) not valid;
alter table public.posts add constraint football_post check(sport in ('Futebol','Futsal','Futebol society')) not valid;
alter table public.teams add constraint football_team check(sport in ('Futebol','Futsal','Futebol society')) not valid;

alter table public.team_members
 add column contract_until date,
 add column skills smallint[],
 add column score numeric(3,1) generated always as (round((skills[1]+skills[2]+skills[3]+skills[4]+skills[5])/5.0,1)) stored,
 add constraint valid_skills check(skills is null or (array_ndims(skills)=1 and array_lower(skills,1)=1 and cardinality(skills)=5 and array_position(skills,null) is null and 0<=all(skills) and 10>=all(skills)));
create function public.club_record(membership uuid,kind text,marks smallint[] default null,until_date date default null)
returns void language plpgsql security definer set search_path='' as $$
declare m public.team_members;
begin
 select * into strict m from public.team_members where id=membership and left_at is null for update;
 if kind='contract' and jogador.captain(m.team) then
  if until_date < (m.joined at time zone 'America/Sao_Paulo')::date then raise exception 'O fim do contrato antecede a entrada no time.';end if;
  update public.team_members set contract_until=until_date where id=m.id;
 elsif kind='rate' and marks is not null and m.player<>auth.uid() and exists(
 select 1 from public.team_members where player=auth.uid() and team=m.team and left_at is null and role in ('Capitão','Técnico')) then
  update public.team_members set skills=marks where id=m.id;
 else raise exception 'Ação não autorizada';end if;
end $$;
revoke all on function public.club_record(uuid,text,smallint[],date) from public,anon;
grant execute on function public.club_record(uuid,text,smallint[],date) to authenticated;
notify pgrst, 'reload schema';
commit;
