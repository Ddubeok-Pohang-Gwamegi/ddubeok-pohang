-- Account settings: explicit save, server validation, atomic onboarding completion.
alter table public.user_travel_preferences
  add column budget_mode text check (budget_mode in ('free', 'low', 'any')),
  add column walk_speed text not null default 'normal' check (walk_speed in ('slow', 'normal', 'fast'));

create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then return new; end if;
  new.id := old.id;
  new.experience_point := old.experience_point;
  new.level := old.level;
  new.status := old.status;
  new.created_at := old.created_at;
  new.onboarding_completed := old.onboarding_completed;
  return new;
end;
$$;

create or replace function public.save_my_travel_preferences(
  p_expected_user_id uuid,
  p_walking_preference text,
  p_taxi_preference text,
  p_budget_mode text,
  p_walk_speed text,
  p_travel_time_preference integer,
  p_preferred_moods text[]
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  caller uuid := auth.uid();
  saved public.user_travel_preferences;
begin
  if caller is null then raise exception 'AUTHENTICATION_REQUIRED' using errcode = '42501'; end if;
  if p_expected_user_id is distinct from caller then raise exception 'ACCOUNT_CHANGED' using errcode = '42501'; end if;
  if p_walking_preference is null or p_walking_preference not in ('high', 'medium', 'low')
    or p_taxi_preference is null or p_taxi_preference not in ('blocked', 'avoid', 'allow', 'prefer')
    or p_budget_mode is null or p_budget_mode not in ('free', 'low', 'any')
    or p_walk_speed is null or p_walk_speed not in ('slow', 'normal', 'fast')
    or p_travel_time_preference is null or p_travel_time_preference not in (180, 300, 2880)
    or p_preferred_moods is null or cardinality(p_preferred_moods) not between 1 and 6
    or array_position(p_preferred_moods, null) is not null
    or not (p_preferred_moods <@ array['sea', 'market', 'night_view', 'alley', 'healing', 'photo']::text[]) then
    raise exception 'INVALID_PREFERENCES' using errcode = '22023';
  end if;
  perform 1 from public.profiles where id = caller and status = 'active' for update;
  if not found then raise exception 'ACTIVE_PROFILE_REQUIRED' using errcode = '42501'; end if;

  insert into public.user_travel_preferences (
    user_id, walking_preference, taxi_preference, budget_mode, walk_speed,
    travel_time_preference, preferred_moods
  ) values (
    caller, p_walking_preference, p_taxi_preference, p_budget_mode, p_walk_speed,
    p_travel_time_preference, array(select distinct unnest(p_preferred_moods))
  ) on conflict (user_id) do update set
    walking_preference = excluded.walking_preference,
    taxi_preference = case when user_travel_preferences.taxi_preference = 'prefer'
      and excluded.taxi_preference = 'allow' then 'prefer' else excluded.taxi_preference end,
    budget_mode = excluded.budget_mode,
    walk_speed = excluded.walk_speed,
    travel_time_preference = excluded.travel_time_preference,
    preferred_moods = excluded.preferred_moods
  returning * into saved;

  update public.profiles set onboarding_completed = true where id = caller;
  return to_jsonb(saved);
end;
$$;

create or replace function public.set_my_nickname(p_expected_user_id uuid, p_nickname text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  caller uuid := auth.uid();
  nickname_value text := btrim(p_nickname);
  saved public.profiles;
begin
  if caller is null then raise exception 'AUTHENTICATION_REQUIRED' using errcode = '42501'; end if;
  if p_expected_user_id is distinct from caller then raise exception 'ACCOUNT_CHANGED' using errcode = '42501'; end if;
  if nickname_value is null or char_length(nickname_value) not between 1 and 10
    or nickname_value !~ '^[가-힣A-Za-z0-9 ]+$' then
    raise exception 'INVALID_NICKNAME' using errcode = '22023';
  end if;
  update public.profiles set nickname = nickname_value
  where id = caller and status = 'active' returning * into saved;
  if not found then raise exception 'ACTIVE_PROFILE_REQUIRED' using errcode = '42501'; end if;
  return jsonb_build_object('id', saved.id, 'nickname', saved.nickname,
    'experience_point', saved.experience_point, 'level', saved.level,
    'onboarding_completed', saved.onboarding_completed);
end;
$$;

revoke all on function public.save_my_travel_preferences(uuid, text, text, text, text, integer, text[]) from public, anon;
revoke all on function public.set_my_nickname(uuid, text) from public, anon;
grant execute on function public.save_my_travel_preferences(uuid, text, text, text, text, integer, text[]) to authenticated;
grant execute on function public.set_my_nickname(uuid, text) to authenticated;
