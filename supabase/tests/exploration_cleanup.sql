begin;
insert into auth.users(id, raw_user_meta_data) values
 ('f0f0f0f0-0000-4000-8000-000000000401', '{"nickname":"cleanup fixture"}');
insert into public.exploration_sessions(id, user_id, created_request_id, status, started_at, expires_at)
values ('f0f0f0f0-0000-4000-8000-000000000402', 'f0f0f0f0-0000-4000-8000-000000000401',
 'f0f0f0f0-0000-4000-8000-000000000403', 'stopped', now() - interval '25 hours', now() - interval '1 hour');
insert into public.exploration_location_samples(session_id, latitude, longitude, accuracy_m, observed_at, expires_at, batch_request_id, sample_index)
values ('f0f0f0f0-0000-4000-8000-000000000402', 36, 129, 5, now() - interval '25 hours', now() - interval '1 hour',
 'f0f0f0f0-0000-4000-8000-000000000404', 0);
insert into public.exploration_requests(user_id, request_id, action, response, created_at)
values ('f0f0f0f0-0000-4000-8000-000000000401', 'f0f0f0f0-0000-4000-8000-000000000405', 'test', '{}', now() - interval '25 hours');
insert into public.exploration_sessions(id, user_id, created_request_id)
values ('f0f0f0f0-0000-4000-8000-000000000406', 'f0f0f0f0-0000-4000-8000-000000000401',
 'f0f0f0f0-0000-4000-8000-000000000407');
select public.cleanup_expired_exploration_data();
do $$ begin
 if not exists (select 1 from public.exploration_sessions
   where id = 'f0f0f0f0-0000-4000-8000-000000000406' and expires_at = now() + interval '23 hours 50 minutes') then
   raise exception 'Active session removed or retention default incorrect';
 end if;
 if exists (select 1 from public.exploration_sessions where id = 'f0f0f0f0-0000-4000-8000-000000000402')
 or exists (select 1 from public.exploration_location_samples where session_id = 'f0f0f0f0-0000-4000-8000-000000000402')
 or exists (select 1 from public.exploration_requests where user_id = 'f0f0f0f0-0000-4000-8000-000000000401') then
   raise exception 'Expired exploration evidence survived cleanup';
 end if;
 if not exists (select 1 from cron.job where jobname = 'ddubeok-exploration-cleanup' and active and schedule = '* * * * *') then
   raise exception 'Active cleanup schedule missing';
 end if;
end $$;
rollback;
select 'PASS: expired sessions, samples and requests removed; active schedule exists (fixtures rolled back)' as result;
