-- Run after migrations in a configured environment. All fixtures are rolled back.
begin;
insert into auth.users(id, raw_user_meta_data) values
 ('f0f0f0f0-0000-4000-8000-000000000201', '{"nickname":"settings A"}'),
 ('f0f0f0f0-0000-4000-8000-000000000202', '{"nickname":"settings B"}');
set local role authenticated;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000201';
do $$ begin
  update public.profiles set onboarding_completed = true, experience_point = 9999, level = 8 where id = auth.uid();
  if exists (select 1 from public.profiles where id = auth.uid() and (onboarding_completed or experience_point <> 0 or level <> 1)) then
    raise exception 'Protected profile fields changed directly';
  end if;
  begin
    perform public.save_my_travel_preferences(auth.uid(), 'medium', 'blocked', 'low', 'normal', 300, array[]::text[]);
    raise exception 'Empty onboarding preferences accepted';
  exception when invalid_parameter_value then null;
  end;
  if exists (select 1 from public.user_travel_preferences where user_id = auth.uid()) then
    raise exception 'Invalid save partially persisted';
  end if;
  if (select onboarding_completed from public.profiles where id = auth.uid()) then
    raise exception 'Invalid save completed onboarding';
  end if;
end $$;
select public.save_my_travel_preferences(auth.uid(), 'medium', 'blocked', 'any', 'slow', 2880, array['sea', 'photo']);
select public.set_my_nickname(auth.uid(), '포항 여행자');
do $$ begin
  if not exists (select 1 from public.user_travel_preferences where user_id = auth.uid() and taxi_preference = 'blocked' and walking_preference = 'medium' and budget_mode = 'any' and walk_speed = 'slow') then
    raise exception 'Settings did not persist';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and onboarding_completed and nickname = '포항 여행자' and experience_point = 0 and level = 1) then
    raise exception 'Atomic onboarding/nickname/XP check failed';
  end if;
  begin
    perform public.set_my_nickname(auth.uid(), '');
    raise exception 'Empty nickname accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;
set local request.jwt.claim.sub = 'f0f0f0f0-0000-4000-8000-000000000202';
do $$ begin
  begin
    perform public.save_my_travel_preferences('f0f0f0f0-0000-4000-8000-000000000201', 'medium', 'avoid', 'low', 'normal', 300, array['sea']);
    raise exception 'Previous account save accepted after session switch';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_my_nickname('f0f0f0f0-0000-4000-8000-000000000201', 'forged');
    raise exception 'Previous account nickname save accepted';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.user_travel_preferences where user_id <> auth.uid()) then
    raise exception 'Other account settings leaked';
  end if;
  if (select onboarding_completed from public.profiles where id = auth.uid()) then
    raise exception 'Another account onboarding changed';
  end if;
  update public.profiles set nickname = 'forged' where id = 'f0f0f0f0-0000-4000-8000-000000000201';
  if exists (select 1 from public.profiles where id = 'f0f0f0f0-0000-4000-8000-000000000201' and nickname = 'forged') then
    raise exception 'Another account nickname changed';
  end if;
end $$;
set local role anon;
do $$ begin
  begin
    perform public.set_my_nickname(auth.uid(), 'anon');
    raise exception 'Anonymous nickname change allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_my_travel_preferences(auth.uid(), 'medium', 'avoid', 'low', 'normal', 300, array['sea']);
    raise exception 'Anonymous preference save allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
select 'PASS: settings, atomic onboarding, nickname, protected XP, ownership and anonymous restrictions' as result;
