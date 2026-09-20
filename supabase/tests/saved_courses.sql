-- Fixtures and all their side effects are rolled back.
begin;
insert into auth.users(id, raw_user_meta_data) values
 ('f0f0f0f0-0000-4000-8000-000000000301', '{"nickname":"course A"}'),
 ('f0f0f0f0-0000-4000-8000-000000000302', '{"nickname":"course B"}');
set local role authenticated;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000301';
insert into public.saved_courses(course_key, payload) values ('test-shared-key', '{"kind":"custom","title":"A"}');
insert into public.courses(id, creator_id, name, source_key, status, visibility, payload)
values ('f0f0f0f0-0000-4000-8000-000000000303', auth.uid(), 'test', 'test-shared-key', 'published', 'public', '{}');
update public.saved_courses set payload = '{"kind":"custom","title":"updated"}' where course_key = 'test-shared-key';
do $$ begin
 if not exists (select 1 from public.saved_courses where payload->>'title' = 'updated') then
   raise exception 'Own update failed';
 end if;
end $$;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000302';
insert into public.saved_courses(course_key, payload) values ('test-shared-key', '{"kind":"custom","title":"B"}');
insert into public.course_likes(course_id, user_id) values ('f0f0f0f0-0000-4000-8000-000000000303', auth.uid());
do $$ declare affected integer; begin
 update public.saved_courses set payload = '{}' where user_id = 'f0f0f0f0-0000-4000-8000-000000000301';
 get diagnostics affected = row_count;
 if affected <> 0 then raise exception 'Cross-account update allowed'; end if;
 begin
   perform public.delete_my_saved_course_and_publication_for_user('test-shared-key', 'f0f0f0f0-0000-4000-8000-000000000301');
   raise exception 'Stale account deletion allowed';
 exception when insufficient_privilege then null;
 end;
 if not exists (select 1 from public.saved_courses where payload->>'title' = 'B') then
   raise exception 'Account B course was deleted by account A request';
 end if;
end $$;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000301';
select public.delete_my_saved_course_and_publication_for_user('test-shared-key', auth.uid());
reset role;
do $$ begin
 if exists (select 1 from public.saved_courses where user_id = 'f0f0f0f0-0000-4000-8000-000000000301')
 or exists (select 1 from public.courses where id = 'f0f0f0f0-0000-4000-8000-000000000303')
 or exists (select 1 from public.course_likes where course_id = 'f0f0f0f0-0000-4000-8000-000000000303') then
   raise exception 'Atomic course/publication/likes cleanup failed';
 end if;
end $$;
set local role anon;
do $$ begin
 begin
   perform public.delete_my_saved_course_and_publication_for_user('test-shared-key', null);
   raise exception 'Anonymous delete allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
select 'PASS: course updates, account isolation, atomic deletion, likes cleanup, anonymous denial' as result;
