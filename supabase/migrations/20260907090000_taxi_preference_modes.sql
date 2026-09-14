-- ============================================================================
-- 뚜벅포항 — 008. 택시 비허용 옵션 추가
--
-- 기존 설정값(avoid / allow / prefer)은 그대로 유지한다.
-- blocked만 새로 추가해 택시 후보를 만들지 않는 선택을 저장할 수 있게 한다.
-- ============================================================================

alter table public.user_travel_preferences
  drop constraint if exists user_travel_preferences_taxi_preference_check;

alter table public.user_travel_preferences
  add constraint user_travel_preferences_taxi_preference_check
  check (
    taxi_preference is null
    or taxi_preference in ('avoid', 'allow', 'prefer', 'blocked')
  );

comment on column public.user_travel_preferences.taxi_preference is
  '기존 avoid/allow/prefer 설정을 유지하며, blocked는 택시 안 타기다.';
