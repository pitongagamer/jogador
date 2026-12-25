begin;
-- Reject new offers when the athlete explicitly opts out of recruitment.
-- Validate newly sent offers even when the caller bypasses the web form.
create function jogador.check_invitation() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.profiles p where p.id=new.player and p.availability='Indisponível') then
    raise exception 'Este atleta está indisponível para contratação.';
  end if;
  if new.offered_until is null or new.offered_until < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Informe uma data válida para o contrato.';
  end if;
  return new;
end $$;
create trigger recruitment_guard before insert on public.invitations
for each row execute function jogador.check_invitation();
commit;
