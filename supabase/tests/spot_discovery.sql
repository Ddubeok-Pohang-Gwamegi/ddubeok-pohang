-- Run with: npx supabase db query --linked --file supabase/tests/spot_discovery.sql
-- All users, sessions, samples, visits and XP rows are rolled back.
begin;

insert into auth.users(id, raw_user_meta_data)
values ('f0f0f0f0-0000-4000-8000-000000000101', '{"nickname":"spot discovery transaction test"}');

set local role authenticated;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000101';

do $$
declare
  session_result jsonb;
  session_id uuid;
  append_result jsonb;
  confirmation jsonb;
  repeated_confirmation jsonb;
  now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  total_xp integer;
  current_level smallint;
  visit_count integer;
  history_count integer;
begin
  session_result := public.start_exploration_session(
    'f0f0f0f0-0000-4000-8000-000000000111', null
  );
  session_id := (session_result ->> 'sessionId')::uuid;

  append_result := public.append_exploration_samples(
    session_id,
    jsonb_build_array(
      jsonb_build_object(
        'latitude', 36.01343245476991,
        'longitude', 129.3496823362455,
        'accuracyM', 5,
        'observedAtMs', now_ms - 3000
      ),
      jsonb_build_object(
        'latitude', 35.9907989763007,
        'longitude', 129.560687154129,
        'accuracyM', 5,
        'observedAtMs', now_ms - 2000
      ),
      jsonb_build_object(
        'latitude', 36.03387996855639,
        'longitude', 129.3812913607655,
        'accuracyM', 5,
        'observedAtMs', now_ms - 1000
      )
    ),
    'f0f0f0f0-0000-4000-8000-000000000112'
  );

  if (append_result ->> 'acceptedSamples')::integer <> 3 then
    raise exception 'Location sample acceptance failed: %', append_result;
  end if;

  confirmation := public.confirm_spot_visits(
    session_id,
    array[
      'locgo-be674b29b4c66ddd3c760dddae917f78',
      'locgo-243d1645542ae28291fb788610e8ce03',
      'locgo-d6c73d01925dcc512f0d22b22bf39825'
    ],
    'f0f0f0f0-0000-4000-8000-000000000113'
  );

  if (confirmation ->> 'awardedSpotCount')::integer <> 3
    or (confirmation ->> 'awardedXp')::integer <> 60
    or (confirmation ->> 'level')::integer <> 2 then
    raise exception 'Atomic visit/XP/level update failed: %', confirmation;
  end if;

  repeated_confirmation := public.confirm_spot_visits(
    session_id,
    array['locgo-be674b29b4c66ddd3c760dddae917f78'],
    'f0f0f0f0-0000-4000-8000-000000000114'
  );
  if (repeated_confirmation ->> 'awardedXp')::integer <> 0 then
    raise exception 'Duplicate visit awarded XP: %', repeated_confirmation;
  end if;

  -- 같은 request_id는 원래 결과를 반환하고 다시 지급하지 않는다.
  if public.confirm_spot_visits(
    session_id,
    array['locgo-be674b29b4c66ddd3c760dddae917f78'],
    'f0f0f0f0-0000-4000-8000-000000000113'
  ) <> confirmation then
    raise exception 'Confirmation idempotency failed';
  end if;

  select experience_point, level into total_xp, current_level
  from public.profiles where id = auth.uid();
  select count(*) into visit_count
  from public.user_spot_visits where user_id = auth.uid();
  select count(*) into history_count
  from public.user_xp_history
  where user_id = auth.uid() and reason = 'FIRST_SPOT_VISIT';

  if total_xp <> 60 or current_level <> 2 or visit_count <> 3 or history_count <> 3 then
    raise exception 'Stored discovery summary is inconsistent';
  end if;

  begin
    insert into public.user_spot_visits(user_id, spot_id)
    select auth.uid(), id from public.spots limit 1;
    raise exception 'Direct visit forgery was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'PASS: server evidence, first-visit XP, level jump, idempotency, and RLS (fixtures rolled back)' as result;
