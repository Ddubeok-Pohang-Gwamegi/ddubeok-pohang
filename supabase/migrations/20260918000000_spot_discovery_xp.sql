-- ============================================================================
-- 스팟 발견형 경험치 시스템
-- - 브라우저가 보낸 원시 위치를 서버에서 다시 검증한다.
-- - 같은 사용자의 같은 스팟은 최초 1회만 20 XP를 지급한다.
-- - 방문 기록, XP 원장, 프로필 XP/레벨을 한 트랜잭션으로 갱신한다.
-- ============================================================================

alter table public.spots
  add column if not exists client_spot_id text,
  add column if not exists visit_eligible boolean not null default false,
  add column if not exists visit_radius_m integer,
  add column if not exists verification_latitude double precision,
  add column if not exists verification_longitude double precision;

create unique index if not exists spots_client_spot_id_key
  on public.spots (client_spot_id)
  where client_spot_id is not null;

alter table public.spots
  drop constraint if exists spots_visit_radius_check,
  add constraint spots_visit_radius_check
    check (not visit_eligible or (visit_radius_m is not null and visit_radius_m > 0)),
  drop constraint if exists spots_verification_coordinates_check,
  add constraint spots_verification_coordinates_check check (
    (verification_latitude is null and verification_longitude is null)
    or (
      verification_latitude between -90 and 90
      and verification_longitude between -180 and 180
    )
  );

alter table public.user_spot_visits
  add column if not exists verification_method text,
  add column if not exists nearest_distance_m numeric,
  add column if not exists gps_accuracy_m numeric,
  add column if not exists earned_xp integer not null default 0,
  add column if not exists confirmation_request_id uuid,
  add column if not exists exploration_session_id uuid;

alter table public.user_spot_visits
  drop constraint if exists user_spot_visits_earned_xp_check,
  add constraint user_spot_visits_earned_xp_check check (earned_xp >= 0);

alter table public.user_xp_history
  add column if not exists event_key text,
  add column if not exists request_id uuid,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create unique index if not exists user_xp_history_user_event_key_key
  on public.user_xp_history (user_id, event_key)
  where event_key is not null;

create table if not exists public.exploration_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  status text not null default 'tracking'
    check (status in ('tracking', 'stopped', 'completed', 'expired')),
  started_at timestamptz not null default now(),
  stopped_at timestamptz,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  tracking_consent_at timestamptz not null default now(),
  created_request_id uuid not null,
  unique (user_id, created_request_id)
);

create index if not exists exploration_sessions_user_status_idx
  on public.exploration_sessions (user_id, status, started_at desc);
create unique index if not exists exploration_sessions_one_tracking_per_user
  on public.exploration_sessions (user_id)
  where status = 'tracking';

create table if not exists public.exploration_location_samples (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.exploration_sessions(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m numeric not null check (accuracy_m >= 0),
  speed_mps numeric,
  heading_degrees numeric,
  observed_at timestamptz not null,
  received_at timestamptz not null default now(),
  expires_at timestamptz not null,
  batch_request_id uuid not null,
  sample_index integer not null check (sample_index >= 0),
  unique (session_id, batch_request_id, sample_index)
);

create index if not exists exploration_location_samples_session_time_idx
  on public.exploration_location_samples (session_id, observed_at);
create index if not exists exploration_location_samples_expiry_idx
  on public.exploration_location_samples (expires_at);

create table if not exists public.spot_visit_candidates (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.exploration_sessions(id) on delete cascade,
  spot_id uuid not null references public.spots(id) on delete cascade,
  detection_type text not null
    check (detection_type in ('DIRECT_PROXIMITY', 'PATH_PROXIMITY')),
  nearest_distance_m numeric not null check (nearest_distance_m >= 0),
  best_accuracy_m numeric not null check (best_accuracy_m >= 0),
  worst_accuracy_m numeric not null check (worst_accuracy_m >= 0),
  observed_from timestamptz not null,
  observed_to timestamptz not null,
  confidence text not null check (confidence in ('HIGH', 'STANDARD')),
  status text not null default 'pending'
    check (status in ('pending', 'awarded', 'already_visited', 'rejected', 'expired')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (session_id, spot_id)
);

create index if not exists spot_visit_candidates_session_status_idx
  on public.spot_visit_candidates (session_id, status, created_at);

create table if not exists public.exploration_requests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

alter table public.user_spot_visits
  drop constraint if exists user_spot_visits_exploration_session_id_fkey,
  add constraint user_spot_visits_exploration_session_id_fkey
    foreign key (exploration_session_id)
    references public.exploration_sessions(id) on delete set null;

alter table public.exploration_sessions enable row level security;
alter table public.exploration_location_samples enable row level security;
alter table public.spot_visit_candidates enable row level security;
alter table public.exploration_requests enable row level security;

create policy exploration_sessions_select_own
  on public.exploration_sessions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy exploration_location_samples_select_own
  on public.exploration_location_samples for select
  to authenticated
  using (exists (
    select 1 from public.exploration_sessions session
    where session.id = exploration_location_samples.session_id
      and session.user_id = (select auth.uid())
  ));

create policy spot_visit_candidates_select_own
  on public.spot_visit_candidates for select
  to authenticated
  using (exists (
    select 1 from public.exploration_sessions session
    where session.id = spot_visit_candidates.session_id
      and session.user_id = (select auth.uid())
  ));

create or replace function public.spot_discovery_level(total_xp integer)
returns smallint
language sql
immutable
strict
set search_path = public
as $function$
  select case
    when total_xp >= 5000 then 8
    when total_xp >= 3000 then 7
    when total_xp >= 1800 then 6
    when total_xp >= 1000 then 5
    when total_xp >= 500 then 4
    when total_xp >= 200 then 3
    when total_xp >= 60 then 2
    else 1
  end::smallint;
$function$;

create or replace function public.spot_distance_m(
  latitude_a double precision,
  longitude_a double precision,
  latitude_b double precision,
  longitude_b double precision
)
returns double precision
language sql
immutable
strict
set search_path = public
as $function$
  select 6371008.8 * 2 * asin(
    least(1.0, sqrt(
      power(sin(radians(latitude_b - latitude_a) / 2), 2)
      + cos(radians(latitude_a)) * cos(radians(latitude_b))
      * power(sin(radians(longitude_b - longitude_a) / 2), 2)
    ))
  );
$function$;

create or replace function public.spot_segment_distance_m(
  spot_latitude double precision,
  spot_longitude double precision,
  start_latitude double precision,
  start_longitude double precision,
  end_latitude double precision,
  end_longitude double precision
)
returns double precision
language plpgsql
immutable
strict
set search_path = public
as $function$
declare
  earth_radius constant double precision := 6371008.8;
  reference_latitude double precision;
  point_x double precision;
  point_y double precision;
  start_x double precision;
  start_y double precision;
  end_x double precision;
  end_y double precision;
  delta_x double precision;
  delta_y double precision;
  denominator double precision;
  fraction double precision;
begin
  reference_latitude := radians((spot_latitude + start_latitude + end_latitude) / 3.0);
  point_x := radians(spot_longitude) * cos(reference_latitude) * earth_radius;
  point_y := radians(spot_latitude) * earth_radius;
  start_x := radians(start_longitude) * cos(reference_latitude) * earth_radius;
  start_y := radians(start_latitude) * earth_radius;
  end_x := radians(end_longitude) * cos(reference_latitude) * earth_radius;
  end_y := radians(end_latitude) * earth_radius;
  delta_x := end_x - start_x;
  delta_y := end_y - start_y;
  denominator := delta_x * delta_x + delta_y * delta_y;

  if denominator = 0 then
    return sqrt(power(point_x - start_x, 2) + power(point_y - start_y, 2));
  end if;

  fraction := greatest(0.0, least(1.0,
    ((point_x - start_x) * delta_x + (point_y - start_y) * delta_y) / denominator
  ));
  return sqrt(
    power(point_x - (start_x + fraction * delta_x), 2)
    + power(point_y - (start_y + fraction * delta_y), 2)
  );
end;
$function$;

create or replace function public.start_exploration_session(
  p_request_id uuid,
  p_course_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  current_user_id uuid := auth.uid();
  existing_response jsonb;
  new_session public.exploration_sessions;
  result jsonb;
begin
  if current_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  select response into existing_response
  from public.exploration_requests
  where user_id = current_user_id and exploration_requests.request_id = p_request_id;
  if existing_response is not null then return existing_response; end if;

  update public.exploration_sessions
  set status = 'expired'
  where user_id = current_user_id and status = 'tracking' and expires_at <= now();

  update public.exploration_sessions
  set status = 'stopped', stopped_at = coalesce(stopped_at, now())
  where user_id = current_user_id and status = 'tracking';

  insert into public.exploration_sessions (
    user_id, course_id, status, tracking_consent_at, created_request_id
  ) values (
    current_user_id, p_course_id, 'tracking', now(), p_request_id
  ) returning * into new_session;

  result := jsonb_build_object(
    'sessionId', new_session.id,
    'status', new_session.status,
    'startedAt', new_session.started_at,
    'expiresAt', new_session.expires_at,
    'samplePolicy', jsonb_build_object(
      'maximumAccuracyM', 60,
      'maximumInterpolationGapMs', 30000,
      'staleWatchThresholdMs', 15000
    )
  );

  insert into public.exploration_requests (user_id, request_id, action, response)
  values (current_user_id, p_request_id, 'START', result);
  return result;
end;
$function$;

create or replace function public.get_exploration_candidates(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  current_user_id uuid := auth.uid();
  result jsonb;
begin
  if current_user_id is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if not exists (
    select 1 from public.exploration_sessions
    where id = p_session_id and user_id = current_user_id
  ) then raise exception 'INVALID_SESSION'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'spotId', spot.client_spot_id,
    'detectionType', candidate.detection_type,
    'nearestDistanceM', round(candidate.nearest_distance_m, 1),
    'bestAccuracyM', round(candidate.best_accuracy_m, 1),
    'worstAccuracyM', round(candidate.worst_accuracy_m, 1),
    'observedFrom', candidate.observed_from,
    'observedTo', candidate.observed_to,
    'confidence', candidate.confidence,
    'status', upper(candidate.status)
  ) order by candidate.created_at), '[]'::jsonb)
  into result
  from public.spot_visit_candidates candidate
  join public.spots spot on spot.id = candidate.spot_id
  where candidate.session_id = p_session_id
    and spot.client_spot_id is not null;

  return result;
end;
$function$;

create or replace function public.append_exploration_samples(
  p_session_id uuid,
  p_samples jsonb,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  current_user_id uuid := auth.uid();
  existing_response jsonb;
  owning_session public.exploration_sessions;
  accepted_count integer := 0;
  result jsonb;
  candidates jsonb;
begin
  if current_user_id is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;

  select response into existing_response
  from public.exploration_requests
  where user_id = current_user_id and exploration_requests.request_id = p_request_id;
  if existing_response is not null then return existing_response; end if;

  if jsonb_typeof(p_samples) <> 'array' or jsonb_array_length(p_samples) > 50 then
    raise exception 'INVALID_SAMPLE_BATCH';
  end if;

  select * into owning_session
  from public.exploration_sessions
  where id = p_session_id and user_id = current_user_id
  for update;
  if not found or owning_session.status <> 'tracking' or owning_session.expires_at <= now() then
    raise exception 'INVALID_SESSION';
  end if;

  insert into public.exploration_location_samples (
    session_id, latitude, longitude, accuracy_m, speed_mps, heading_degrees,
    observed_at, expires_at, batch_request_id, sample_index
  )
  select
    p_session_id,
    (item ->> 'latitude')::double precision,
    (item ->> 'longitude')::double precision,
    (item ->> 'accuracyM')::numeric,
    case when jsonb_typeof(item -> 'speedMps') = 'number' then (item ->> 'speedMps')::numeric end,
    case when jsonb_typeof(item -> 'headingDegrees') = 'number' then (item ->> 'headingDegrees')::numeric end,
    to_timestamp((item ->> 'observedAtMs')::double precision / 1000.0),
    least(owning_session.expires_at, now() + interval '24 hours'),
    p_request_id,
    (ordinal - 1)::integer
  from jsonb_array_elements(p_samples) with ordinality as entry(item, ordinal)
  where jsonb_typeof(item -> 'latitude') = 'number'
    and jsonb_typeof(item -> 'longitude') = 'number'
    and jsonb_typeof(item -> 'accuracyM') = 'number'
    and jsonb_typeof(item -> 'observedAtMs') = 'number'
    and (item ->> 'latitude')::double precision between -90 and 90
    and (item ->> 'longitude')::double precision between -180 and 180
    and (item ->> 'accuracyM')::double precision between 0 and 60
    and to_timestamp((item ->> 'observedAtMs')::double precision / 1000.0)
      between owning_session.started_at - interval '5 minutes' and now() + interval '5 seconds'
  on conflict (session_id, batch_request_id, sample_index) do nothing;

  get diagnostics accepted_count = row_count;

  with current_samples as (
    select sample.*
    from public.exploration_location_samples sample
    where sample.session_id = p_session_id
      and sample.batch_request_id = p_request_id
  ), evidence as (
    select
      current_sample.*,
      previous_sample.latitude as previous_latitude,
      previous_sample.longitude as previous_longitude,
      previous_sample.accuracy_m as previous_accuracy_m,
      previous_sample.observed_at as previous_observed_at
    from current_samples current_sample
    left join lateral (
      select previous.*
      from public.exploration_location_samples previous
      where previous.session_id = current_sample.session_id
        and (
          previous.observed_at < current_sample.observed_at
          or (previous.observed_at = current_sample.observed_at and previous.id < current_sample.id)
        )
      order by previous.observed_at desc, previous.id desc
      limit 1
    ) previous_sample on true
  ), detections as (
    select
      spot.id as spot_id,
      evidence.observed_at,
      evidence.previous_observed_at,
      evidence.accuracy_m,
      evidence.previous_accuracy_m,
      public.spot_distance_m(
        coalesce(spot.verification_latitude, spot.latitude),
        coalesce(spot.verification_longitude, spot.longitude),
        evidence.latitude,
        evidence.longitude
      ) as direct_distance_m,
      case when
        evidence.previous_observed_at is not null
        and evidence.observed_at > evidence.previous_observed_at
        and evidence.observed_at - evidence.previous_observed_at <= interval '30 seconds'
        and public.spot_distance_m(
          evidence.previous_latitude, evidence.previous_longitude,
          evidence.latitude, evidence.longitude
        ) <= 2000
        and public.spot_distance_m(
          evidence.previous_latitude, evidence.previous_longitude,
          evidence.latitude, evidence.longitude
        ) / extract(epoch from (evidence.observed_at - evidence.previous_observed_at)) <= 100
      then public.spot_segment_distance_m(
        coalesce(spot.verification_latitude, spot.latitude),
        coalesce(spot.verification_longitude, spot.longitude),
        evidence.previous_latitude,
        evidence.previous_longitude,
        evidence.latitude,
        evidence.longitude
      ) end as path_distance_m,
      spot.visit_radius_m
    from evidence
    join public.spots spot
      on spot.is_active
      and spot.visit_eligible
      and spot.client_spot_id is not null
      and coalesce(spot.verification_latitude, spot.latitude) is not null
      and coalesce(spot.verification_longitude, spot.longitude) is not null
      and not exists (
        select 1 from public.user_spot_visits visited
        where visited.user_id = current_user_id and visited.spot_id = spot.id
      )
  ), matched as (
    select distinct on (spot_id)
      spot_id,
      case when direct_distance_m <= visit_radius_m
        then 'DIRECT_PROXIMITY' else 'PATH_PROXIMITY' end as detection_type,
      least(direct_distance_m, coalesce(path_distance_m, direct_distance_m)) as nearest_distance_m,
      least(accuracy_m, coalesce(previous_accuracy_m, accuracy_m)) as best_accuracy_m,
      greatest(accuracy_m, coalesce(previous_accuracy_m, accuracy_m)) as worst_accuracy_m,
      case when direct_distance_m <= visit_radius_m
        then observed_at else previous_observed_at end as observed_from,
      observed_at as observed_to,
      case when greatest(accuracy_m, coalesce(previous_accuracy_m, accuracy_m)) <= 25
        and least(direct_distance_m, coalesce(path_distance_m, direct_distance_m)) <= visit_radius_m
        then 'HIGH' else 'STANDARD' end as confidence
    from detections
    where direct_distance_m <= visit_radius_m or path_distance_m <= visit_radius_m
    order by spot_id, least(direct_distance_m, coalesce(path_distance_m, direct_distance_m))
  )
  insert into public.spot_visit_candidates (
    session_id, spot_id, detection_type, nearest_distance_m,
    best_accuracy_m, worst_accuracy_m, observed_from, observed_to, confidence
  )
  select
    p_session_id, spot_id, detection_type, nearest_distance_m,
    best_accuracy_m, worst_accuracy_m, observed_from, observed_to, confidence
  from matched
  on conflict (session_id, spot_id) do update set
    detection_type = case
      when excluded.detection_type = 'DIRECT_PROXIMITY' then excluded.detection_type
      else spot_visit_candidates.detection_type
    end,
    nearest_distance_m = least(spot_visit_candidates.nearest_distance_m, excluded.nearest_distance_m),
    best_accuracy_m = least(spot_visit_candidates.best_accuracy_m, excluded.best_accuracy_m),
    worst_accuracy_m = least(spot_visit_candidates.worst_accuracy_m, excluded.worst_accuracy_m),
    observed_from = least(spot_visit_candidates.observed_from, excluded.observed_from),
    observed_to = greatest(spot_visit_candidates.observed_to, excluded.observed_to),
    confidence = case
      when spot_visit_candidates.confidence = 'HIGH' or excluded.confidence = 'HIGH' then 'HIGH'
      else 'STANDARD'
    end;

  candidates := public.get_exploration_candidates(p_session_id);
  result := jsonb_build_object(
    'acceptedSamples', accepted_count,
    'rejectedSamples', jsonb_array_length(p_samples) - accepted_count,
    'candidates', candidates
  );

  insert into public.exploration_requests (user_id, request_id, action, response)
  values (current_user_id, p_request_id, 'APPEND_SAMPLES', result);
  return result;
end;
$function$;

create or replace function public.confirm_spot_visits(
  p_session_id uuid,
  p_selected_spot_ids text[],
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  current_user_id uuid := auth.uid();
  existing_response jsonb;
  owning_session public.exploration_sessions;
  selected_spot_id text;
  selected_spot public.spots;
  candidate public.spot_visit_candidates;
  candidate_id uuid;
  inserted_visit_id uuid;
  inserted_xp_id uuid;
  result_rows jsonb := '[]'::jsonb;
  result_status text;
  awarded_count integer := 0;
  previous_xp integer;
  previous_level smallint;
  total_xp integer;
  final_level smallint;
  result jsonb;
begin
  if current_user_id is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if coalesce(array_length(p_selected_spot_ids, 1), 0) = 0
    or array_length(p_selected_spot_ids, 1) > 100 then
    raise exception 'INVALID_SPOT_SELECTION';
  end if;

  select response into existing_response
  from public.exploration_requests
  where user_id = current_user_id and exploration_requests.request_id = p_request_id;
  if existing_response is not null then return existing_response; end if;

  select * into owning_session
  from public.exploration_sessions
  where id = p_session_id and user_id = current_user_id
  for update;
  if not found or owning_session.status not in ('tracking', 'stopped') or owning_session.expires_at <= now() then
    raise exception 'INVALID_SESSION';
  end if;

  select experience_point, level into previous_xp, previous_level
  from public.profiles where id = current_user_id for update;

  for selected_spot_id in select distinct unnest(p_selected_spot_ids)
  loop
    candidate_id := null;
    inserted_visit_id := null;
    inserted_xp_id := null;

    select * into selected_spot from public.spots
    where client_spot_id = selected_spot_id;

    if not found then
      result_status := 'INSUFFICIENT_EVIDENCE';
    elsif not selected_spot.is_active then
      result_status := 'SPOT_INACTIVE';
    elsif not selected_spot.visit_eligible then
      result_status := 'SPOT_NOT_ELIGIBLE';
    else
      select * into candidate from public.spot_visit_candidates
      where spot_visit_candidates.session_id = p_session_id
        and spot_id = selected_spot.id;

      if not found then
        result_status := 'INSUFFICIENT_EVIDENCE';
      else
        candidate_id := candidate.id;
        if exists (
          select 1 from public.user_spot_visits
          where user_id = current_user_id and spot_id = selected_spot.id
        ) then
          result_status := 'ALREADY_VISITED';
        elsif candidate.status <> 'pending' then
          result_status := 'INSUFFICIENT_EVIDENCE';
        else
          insert into public.user_spot_visits (
            user_id, spot_id, verification_method, nearest_distance_m,
            gps_accuracy_m, earned_xp, confirmation_request_id, exploration_session_id
          ) values (
            current_user_id, selected_spot.id, candidate.detection_type,
            candidate.nearest_distance_m, candidate.best_accuracy_m,
            20, p_request_id, p_session_id
          )
          on conflict (user_id, spot_id) do nothing
          returning id into inserted_visit_id;

          if inserted_visit_id is null then
            result_status := 'ALREADY_VISITED';
          else
            insert into public.user_xp_history (
              user_id, amount, reason, spot_id, event_key, request_id, metadata
            ) values (
              current_user_id, 20, 'FIRST_SPOT_VISIT', selected_spot.id,
              'FIRST_SPOT_VISIT:' || selected_spot.id::text,
              p_request_id,
              jsonb_build_object(
                'ruleVersion', 1,
                'verificationMethod', candidate.detection_type,
                'nearestDistanceM', candidate.nearest_distance_m
              )
            )
            on conflict (user_id, event_key) where event_key is not null do nothing
            returning id into inserted_xp_id;

            if inserted_xp_id is null then
              result_status := 'ALREADY_VISITED';
              update public.user_spot_visits set earned_xp = 0
              where id = inserted_visit_id;
            else
              result_status := 'AWARDED';
              awarded_count := awarded_count + 1;
            end if;
          end if;
        end if;
      end if;
    end if;

    if candidate_id is not null then
      update public.spot_visit_candidates
      set status = case result_status
        when 'AWARDED' then 'awarded'
        when 'ALREADY_VISITED' then 'already_visited'
        else 'rejected'
      end,
      confirmed_at = now()
      where id = candidate_id;
    end if;

    result_rows := result_rows || jsonb_build_array(jsonb_build_object(
      'spotId', selected_spot_id,
      'status', result_status,
      'awardedXp', case when result_status = 'AWARDED' then 20 else 0 end
    ));
  end loop;

  total_xp := previous_xp + awarded_count * 20;
  final_level := public.spot_discovery_level(total_xp);
  update public.profiles
  set experience_point = total_xp, level = final_level
  where id = current_user_id;

  if owning_session.status = 'stopped' and not exists (
    select 1 from public.spot_visit_candidates
    where spot_visit_candidates.session_id = p_session_id
      and spot_visit_candidates.status = 'pending'
  ) then
    update public.exploration_sessions
    set status = 'completed', stopped_at = coalesce(stopped_at, now())
    where id = p_session_id;
    delete from public.exploration_location_samples
    where exploration_location_samples.session_id = p_session_id;
  end if;

  result := jsonb_build_object(
    'requestId', p_request_id,
    'results', result_rows,
    'awardedSpotCount', awarded_count,
    'awardedXp', awarded_count * 20,
    'totalXp', total_xp,
    'previousLevel', previous_level,
    'level', final_level
  );

  insert into public.exploration_requests (user_id, request_id, action, response)
  values (current_user_id, p_request_id, 'CONFIRM', result);
  return result;
end;
$function$;

create or replace function public.stop_exploration_session(
  p_session_id uuid,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  current_user_id uuid := auth.uid();
  existing_response jsonb;
  result jsonb;
  final_status text := 'stopped';
begin
  if current_user_id is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  select response into existing_response
  from public.exploration_requests
  where user_id = current_user_id and exploration_requests.request_id = p_request_id;
  if existing_response is not null then return existing_response; end if;

  update public.exploration_sessions
  set status = case when status = 'completed' then status else 'stopped' end,
      stopped_at = coalesce(stopped_at, now()),
      expires_at = least(expires_at, now() + interval '24 hours')
  where id = p_session_id and user_id = current_user_id;
  if not found then raise exception 'INVALID_SESSION'; end if;

  if not exists (
    select 1 from public.spot_visit_candidates
    where spot_visit_candidates.session_id = p_session_id
      and spot_visit_candidates.status = 'pending'
  ) then
    final_status := 'completed';
    update public.exploration_sessions set status = 'completed' where id = p_session_id;
    delete from public.exploration_location_samples
    where exploration_location_samples.session_id = p_session_id;
  end if;

  result := jsonb_build_object('sessionId', p_session_id, 'status', final_status);
  insert into public.exploration_requests (user_id, request_id, action, response)
  values (current_user_id, p_request_id, 'STOP', result);
  return result;
end;
$function$;

create or replace function public.get_exploration_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  current_user_id uuid := auth.uid();
  total_xp integer;
  current_level smallint;
  level_name text;
  next_level_xp integer;
  unique_visited_count integer;
  eligible_count integer;
  pending_count integer;
  visited_ids jsonb;
begin
  if current_user_id is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  select experience_point, level into total_xp, current_level
  from public.profiles where id = current_user_id;
  current_level := public.spot_discovery_level(total_xp);

  level_name := (array[
    '방구석 탈출러', '집 앞 산책러', '동네 한바퀴', '골목 탐험가',
    '뚜벅이 여행자', '바닷바람을 즐기는 자', '포항 탐험대장', '뚜벅 포항 마스터'
  ])[current_level];
  next_level_xp := (array[60, 200, 500, 1000, 1800, 3000, 5000, null])[current_level];

  select count(*), coalesce(jsonb_agg(spot.client_spot_id) filter (
    where spot.client_spot_id is not null
  ), '[]'::jsonb)
  into unique_visited_count, visited_ids
  from public.user_spot_visits visit
  join public.spots spot on spot.id = visit.spot_id
  where visit.user_id = current_user_id;

  select count(*) into eligible_count
  from public.spots where is_active and visit_eligible and client_spot_id is not null;

  select count(*) into pending_count
  from public.spot_visit_candidates candidate
  join public.exploration_sessions session on session.id = candidate.session_id
  where session.user_id = current_user_id and candidate.status = 'pending'
    and session.expires_at > now();

  return jsonb_build_object(
    'totalXp', total_xp,
    'level', current_level,
    'levelName', level_name,
    'nextLevelXp', next_level_xp,
    'uniqueVisitedSpotCount', unique_visited_count,
    'totalEligibleSpotCount', eligible_count,
    'pendingCandidateCount', pending_count,
    'visitedSpotIds', visited_ids
  );
end;
$function$;

create or replace function public.cleanup_expired_exploration_data()
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  deleted_count integer;
begin
  update public.exploration_sessions
  set status = 'expired'
  where expires_at <= now() and status in ('tracking', 'stopped');

  delete from public.exploration_sessions where expires_at <= now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$function$;

revoke all on table public.exploration_sessions from anon, authenticated;
revoke all on table public.exploration_location_samples from anon, authenticated;
revoke all on table public.spot_visit_candidates from anon, authenticated;
revoke all on table public.exploration_requests from anon, authenticated;
grant select on public.exploration_sessions to authenticated;
grant select on public.exploration_location_samples to authenticated;
grant select on public.spot_visit_candidates to authenticated;

revoke execute on function public.spot_discovery_level(integer) from public, anon, authenticated;
revoke execute on function public.spot_distance_m(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.spot_segment_distance_m(double precision, double precision, double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.cleanup_expired_exploration_data() from public, anon, authenticated;
grant execute on function public.cleanup_expired_exploration_data() to service_role;

revoke execute on function public.start_exploration_session(uuid, uuid) from public, anon;
revoke execute on function public.append_exploration_samples(uuid, jsonb, uuid) from public, anon;
revoke execute on function public.get_exploration_candidates(uuid) from public, anon;
revoke execute on function public.confirm_spot_visits(uuid, text[], uuid) from public, anon;
revoke execute on function public.stop_exploration_session(uuid, uuid) from public, anon;
revoke execute on function public.get_exploration_summary() from public, anon;
grant execute on function public.start_exploration_session(uuid, uuid) to authenticated;
grant execute on function public.append_exploration_samples(uuid, jsonb, uuid) to authenticated;
grant execute on function public.get_exploration_candidates(uuid) to authenticated;
grant execute on function public.confirm_spot_visits(uuid, text[], uuid) to authenticated;
grant execute on function public.stop_exploration_session(uuid, uuid) to authenticated;
grant execute on function public.get_exploration_summary() to authenticated;

comment on table public.exploration_location_samples is
  '스팟 방문 서버 검증용 임시 위치 증거. 인증 완료 또는 최대 24시간 뒤 삭제한다.';
comment on function public.confirm_spot_visits(uuid, text[], uuid) is
  '인증 후보를 재검증하고 최초 방문, XP 원장, 프로필 레벨을 원자적으로 갱신한다.';
