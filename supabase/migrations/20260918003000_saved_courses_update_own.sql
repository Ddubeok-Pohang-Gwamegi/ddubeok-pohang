-- 직접 만든 개인 코스의 제목·설명·추천 체류시간·스팟 순서를 갱신한다.
-- 다른 사용자의 saved_courses 행은 기존과 동일하게 읽기·수정할 수 없다.
create policy saved_courses_update_own
  on public.saved_courses for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant update on public.saved_courses to authenticated;
