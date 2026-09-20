export const PREFERENCE_OPTIONS = {
  WALKING_PREFERENCES: ['high', 'moderate', 'low'],
  BUDGETS: ['free', 'low', 'any'],
  WALK_SPEEDS: ['slow', 'normal', 'fast'],
  TAXI_MODES: ['blocked', 'discouraged', 'allowed'],
};
export const DEFAULT_PREFERENCES = {
  walkingPreference: 'moderate', budget: 'low', taxiMode: 'discouraged', walkSpeed: 'normal',
};
const WALK_LABELS = { high: '많이 걷기', moderate: '적당히 걷기', low: '최소 걷기' };
const WALK_VALUES = Object.fromEntries(Object.entries(WALK_LABELS).map(([key, label]) => [label, key]));
const DURATIONS = {
  '짧게 둘러보기 (약 2~4시간)': 180,
  '여유롭게 즐기기 (약 4~6시간)': 300,
  '1박 2일로 즐기기': 2880,
};
const MOODS = { 바다: 'sea', 시장: 'market', 야경: 'night_view', 골목: 'alley', 힐링: 'healing', 사진: 'photo' };
const TAXI_TO_DB = { blocked: 'blocked', discouraged: 'avoid', allowed: 'allow' };

export function normalizePreferences(raw = {}) {
  raw = raw && typeof raw === 'object' ? raw : {};
  return {
    walkingPreference: PREFERENCE_OPTIONS.WALKING_PREFERENCES.includes(raw.walkingPreference) ? raw.walkingPreference : 'moderate',
    budget: PREFERENCE_OPTIONS.BUDGETS.includes(raw.budget) ? raw.budget : 'low',
    taxiMode: PREFERENCE_OPTIONS.TAXI_MODES.includes(raw.taxiMode) ? raw.taxiMode : raw.taxiAllowed === true ? 'allowed' : 'discouraged',
    walkSpeed: PREFERENCE_OPTIONS.WALK_SPEEDS.includes(raw.walkSpeed) ? raw.walkSpeed : 'normal',
  };
}

export function defaultConditions(preferences = DEFAULT_PREFERENCES) {
  return {
    duration: '여유롭게 즐기기 (약 4~6시간)',
    walkingPreference: WALK_LABELS[preferences.walkingPreference],
    taxiPreference: preferences.taxiMode === 'allowed',
    atmosphere: ['바다', '시장'],
  };
}

export function applyPreferencePatch(settings, patch) {
  const preferences = normalizePreferences({ ...settings.preferences, ...patch });
  const labels = defaultConditions(preferences);
  return {
    preferences,
    conditions: settings.conditions ? {
      ...settings.conditions,
      walkingPreference: labels.walkingPreference,
      taxiPreference: labels.taxiPreference,
    } : null,
  };
}

export function prepareTravelPreferences(form, current) {
  if (!Object.hasOwn(DURATIONS, form?.duration) || !Object.hasOwn(WALK_VALUES, form?.walkingPreference)
    || typeof form?.taxiPreference !== 'boolean' || !Array.isArray(form?.atmosphere)
    || !form.atmosphere.length || form.atmosphere.some((mood) => !Object.hasOwn(MOODS, mood))) {
    throw new Error('여행 시간, 걷기 성향, 분위기를 모두 선택해 주세요.');
  }
  const conditions = { ...form, atmosphere: [...new Set(form.atmosphere)] };
  const preferences = normalizePreferences({
    ...current,
    walkingPreference: WALK_VALUES[form.walkingPreference],
    // Turning off the occasional-taxi option must not undo an explicit taxi ban.
    taxiMode: form.taxiPreference ? 'allowed' : current.taxiMode === 'blocked' ? 'blocked' : 'discouraged',
  });
  return { conditions, preferences, args: {
    p_walking_preference: preferences.walkingPreference === 'moderate' ? 'medium' : preferences.walkingPreference,
    p_taxi_preference: TAXI_TO_DB[preferences.taxiMode],
    p_budget_mode: preferences.budget,
    p_walk_speed: preferences.walkSpeed,
    p_travel_time_preference: DURATIONS[conditions.duration],
    p_preferred_moods: conditions.atmosphere.map((mood) => MOODS[mood]),
  } };
}

export function travelPreferencesFromRow(row) {
  if (!row) return null;
  const preferences = normalizePreferences({
    walkingPreference: row.walking_preference === 'medium' ? 'moderate' : row.walking_preference,
    taxiMode: ({ avoid: 'discouraged', allow: 'allowed', prefer: 'allowed', blocked: 'blocked' })[row.taxi_preference],
    budget: row.budget_mode ?? (row.budget_preference === 0 ? 'free' : 'low'),
    walkSpeed: row.walk_speed,
  });
  const fallback = defaultConditions(preferences);
  const atmosphere = Object.entries(MOODS).filter(([, code]) => row.preferred_moods?.includes(code)).map(([label]) => label);
  const duration = Object.keys(DURATIONS).find((label) => DURATIONS[label] === row.travel_time_preference)
    ?? (row.travel_time_preference >= 1440 ? '1박 2일로 즐기기' : row.travel_time_preference > 0 && row.travel_time_preference <= 240 ? '짧게 둘러보기 (약 2~4시간)' : fallback.duration);
  return { preferences, conditions: { ...fallback, duration, atmosphere: atmosphere.length ? atmosphere : fallback.atmosphere } };
}

export function validateNickname(value) {
  const nickname = String(value ?? '').normalize('NFC').trim();
  if (!/^[가-힣A-Za-z0-9 ]{1,10}$/.test(nickname)) {
    throw new Error('닉네임은 한글·영문·숫자·공백으로 1~10자 입력해 주세요.');
  }
  return nickname;
}
