begin;
-- Only the system administrator can delete an individual virtual-character post.
-- Do not change the campaign counters, future schedule, or unique-caption history.
create function public.bia_delete_post(p_post_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from jogador.administrators where user_id=auth.uid()) then
    raise exception 'Apenas administradores do sistema podem excluir publicações da Bia' using errcode='42501';
  end if;
  delete from public.bia_test_posts where id=p_post_id;
  return found;
end $$;
revoke all on function public.bia_delete_post(uuid) from public,anon,authenticated;
grant execute on function public.bia_delete_post(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
