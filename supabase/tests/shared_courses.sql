-- Run with: npx supabase db query --linked --file supabase/tests/shared_courses.sql
-- Fixtures, publications and likes are always rolled back.
begin;
insert into auth.users(id, raw_user_meta_data) values
 ('f0f0f0f0-0000-4000-8000-000000000001', '{"nickname":"transaction test A"}'),
 ('f0f0f0f0-0000-4000-8000-000000000002', '{"nickname":"transaction test B"}');
set local role authenticated;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000001';
insert into public.courses(id, creator_id, source_key, name, status, visibility, published_at, payload)
values ('f0f0f0f0-0000-4000-8000-000000000003', auth.uid(), 'test-course', 'transaction test', 'published', 'public', now(), '{"steps":[]}');
insert into public.course_likes(course_id, user_id) values
 ('f0f0f0f0-0000-4000-8000-000000000003', auth.uid());
insert into public.course_likes(course_id, user_id) values
 ('f0f0f0f0-0000-4000-8000-000000000003', auth.uid()) on conflict do nothing;
do $$ begin
  if (select like_count from public.course_like_counts(array['f0f0f0f0-0000-4000-8000-000000000003'::uuid])) <> 1 then
    raise exception 'Duplicate like prevention failed';
  end if;
  begin
    insert into public.course_likes(course_id, user_id) values
      ('f0f0f0f0-0000-4000-8000-000000000003', 'f0f0f0f0-0000-4000-8000-000000000002');
    raise exception 'Impersonated like was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.courses(creator_id, source_key, name) values(null, 'editorial-forged', 'forged');
    raise exception 'Editorial impersonation was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000002';
do $$ begin
  if exists (select 1 from public.course_likes where course_id = 'f0f0f0f0-0000-4000-8000-000000000003') then
    raise exception 'Liker identity leaked';
  end if;
  delete from public.course_likes where course_id = 'f0f0f0f0-0000-4000-8000-000000000003';
  if (select like_count from public.course_like_counts(array['f0f0f0f0-0000-4000-8000-000000000003'::uuid])) <> 1 then
    raise exception 'Another user could delete the like';
  end if;
end $$;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000001';
delete from public.course_likes where course_id = 'f0f0f0f0-0000-4000-8000-000000000003';
do $$ begin
  if (select like_count from public.course_like_counts(array['f0f0f0f0-0000-4000-8000-000000000003'::uuid])) <> 0 then
    raise exception 'Unlike failed';
  end if;
end $$;
update public.courses set visibility = 'private' where id = 'f0f0f0f0-0000-4000-8000-000000000003';
set local role anon;
do $$ begin
  if exists (select 1 from public.courses where id = 'f0f0f0f0-0000-4000-8000-000000000003') then
    raise exception 'Private course exposed';
  end if;
  if exists (select 1 from public.course_like_counts(array['f0f0f0f0-0000-4000-8000-000000000003'::uuid])) then
    raise exception 'Private course counts exposed';
  end if;
  begin
    insert into public.course_likes(course_id, user_id) values
      ('00000000-0000-4000-8000-000000000001', 'f0f0f0f0-0000-4000-8000-000000000001');
    raise exception 'Anonymous like allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
select 'PASS: publication, duplicate likes, ownership, unlike, privacy, anonymous restrictions (fixtures rolled back)' as result;
