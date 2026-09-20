-- Additive wrapper keeps existing deployed clients working during rollout.
create or replace function public.delete_my_saved_course_and_publication_for_user(
  p_course_key text, p_expected_user_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null or p_expected_user_id is distinct from auth.uid() then
    raise exception 'Account changed; retry with the current account' using errcode = '42501';
  end if;
  perform public.delete_my_saved_course_and_publication(p_course_key);
end;
$$;
revoke all on function public.delete_my_saved_course_and_publication_for_user(text, uuid) from public, anon;
grant execute on function public.delete_my_saved_course_and_publication_for_user(text, uuid) to authenticated;
