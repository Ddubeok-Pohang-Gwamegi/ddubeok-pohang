-- 직접 만든 개인 코스를 지울 때 연결된 공개 코스도 같은 트랜잭션에서 삭제한다.
-- course_likes.course_id는 courses.id를 ON DELETE CASCADE로 참조하므로 좋아요는 자동으로 정리된다.
create or replace function public.delete_my_saved_course_and_publication(p_course_key text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception '로그인 후 코스를 삭제할 수 있습니다.';
  end if;

  if not exists (
    select 1
    from public.saved_courses
    where user_id = auth.uid()
      and course_key = p_course_key
      and coalesce(payload->>'kind', '') = 'custom'
  ) then
    raise exception '삭제할 개인 코스를 찾을 수 없습니다.';
  end if;

  delete from public.courses
  where creator_id = auth.uid()
    and source_key = p_course_key;

  delete from public.saved_courses
  where user_id = auth.uid()
    and course_key = p_course_key;
end;
$$;

grant execute on function public.delete_my_saved_course_and_publication(text) to authenticated;
