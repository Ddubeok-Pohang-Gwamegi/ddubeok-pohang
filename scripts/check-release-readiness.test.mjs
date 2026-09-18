import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GUEST_DATA_KEYS, clearGuestData, saveGuestTravelSettings } from '../src/lib/guestData.js';
import { defaultConditions, normalizePreferences, prepareTravelPreferences, travelPreferencesFromRow, validateNickname, applyPreferencePatch } from '../src/lib/travelPreferences.js';
import { buildSharedCoursePayload, cleanSharedCoursePayload } from '../src/lib/sharedCoursePayload.js';
import { loadTransitGraph } from '../src/services/transitGraph.js';
import { POST as recordOperationalEvent } from '../api/operational-event.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test('guest reset removes only app-owned device data and leaves auth/other apps alone', () => {
  const storage = memoryStorage(Object.fromEntries([...GUEST_DATA_KEYS, 'sb-test-auth-token', 'unrelated'].map((key) => [key, 'keep'])));
  clearGuestData(storage);
  for (const key of GUEST_DATA_KEYS) assert.equal(storage.getItem(key), null);
  assert.equal(storage.getItem('sb-test-auth-token'), 'keep');
  assert.equal(storage.getItem('unrelated'), 'keep');
});

test('a reset failure propagates and restores data already removed', () => {
  const storage = memoryStorage(Object.fromEntries(GUEST_DATA_KEYS.map((key) => [key, 'saved'])));
  const remove = storage.removeItem;
  storage.removeItem = (key) => { if (key === GUEST_DATA_KEYS[1]) throw new Error('Denied'); remove(key); };
  assert.throws(() => clearGuestData(storage), /Denied/);
  for (const key of GUEST_DATA_KEYS) assert.equal(storage.getItem(key), 'saved');
});

test('guest preferences and recommendation conditions persist together', () => {
  const storage = memoryStorage();
  const preferences = normalizePreferences({ walkingPreference: 'low', taxiMode: 'blocked' });
  const conditions = defaultConditions(preferences);
  saveGuestTravelSettings(storage, { preferences, conditions });
  assert.deepEqual(JSON.parse(storage.getItem('ddubeok.preferences.v1')), preferences);
  assert.deepEqual(JSON.parse(storage.getItem('ddubeok.courseConditions.v1')), conditions);
});

test('partial guest save failure restores the old settings', () => {
  const storage = memoryStorage({ 'ddubeok.preferences.v1': 'old', 'ddubeok.courseConditions.v1': 'old conditions' });
  const write = storage.setItem;
  let failOnce = true;
  storage.setItem = (key, value) => {
    if (key === 'ddubeok.courseConditions.v1' && failOnce) { failOnce = false; throw new Error('Quota exceeded'); }
    write(key, value);
  };
  assert.throws(() => saveGuestTravelSettings(storage, { preferences: {}, conditions: {} }), /Quota/);
  assert.equal(storage.getItem('ddubeok.preferences.v1'), 'old');
  assert.equal(storage.getItem('ddubeok.courseConditions.v1'), 'old conditions');
});

test('all walking/taxi/budget/speed combinations roundtrip through the DB representation', () => {
  for (const walkingPreference of ['high', 'moderate', 'low']) {
    for (const taxiMode of ['blocked', 'discouraged', 'allowed']) {
      for (const budget of ['free', 'low', 'any']) {
        for (const walkSpeed of ['slow', 'normal', 'fast']) {
          const current = { walkingPreference, taxiMode, budget, walkSpeed };
          const result = prepareTravelPreferences(defaultConditions(current), current);
          const row = Object.fromEntries(Object.entries(result.args).map(([key, value]) => [key.slice(2), value]));
          assert.deepEqual(travelPreferencesFromRow(row), { preferences: current, conditions: result.conditions });
        }
      }
    }
  }
});

test('taxi prohibition survives style save, but can explicitly be enabled', () => {
  const current = normalizePreferences({ taxiMode: 'blocked' });
  assert.equal(prepareTravelPreferences(defaultConditions(current), current).args.p_taxi_preference, 'blocked');
  assert.equal(prepareTravelPreferences({ ...defaultConditions(current), taxiPreference: true }, current).args.p_taxi_preference, 'allow');
});

test('route changes stay consistent with style/recommendations and do not re-enable taxis', () => {
  const preferences = normalizePreferences({ taxiMode: 'allowed' });
  const next = applyPreferencePatch({ preferences, conditions: defaultConditions(preferences) }, { taxiMode: 'blocked', walkingPreference: 'low' });
  assert.equal(next.conditions.taxiPreference, false);
  assert.equal(next.conditions.walkingPreference, '최소 걷기');
  assert.equal(prepareTravelPreferences(next.conditions, next.preferences).args.p_taxi_preference, 'blocked');
  assert.equal(applyPreferencePatch({ preferences, conditions: null }, { budget: 'any' }).conditions, null);
});

test('legacy preference rows map without pretending old enum values are new ones', () => {
  const result = travelPreferencesFromRow({ walking_preference: 'medium', taxi_preference: 'prefer', budget_preference: 0, travel_time_preference: 2880, preferred_moods: ['photo', 'sea'] });
  assert.equal(result.preferences.walkingPreference, 'moderate');
  assert.equal(result.preferences.taxiMode, 'allowed');
  assert.equal(result.preferences.budget, 'free');
  assert.equal(result.conditions.duration, '1박 2일로 즐기기');
  assert.deepEqual(result.conditions.atmosphere, ['바다', '사진']);
  assert.equal(travelPreferencesFromRow(null), null);
});

test('incomplete onboarding settings are rejected before a save request', () => {
  const current = normalizePreferences();
  const valid = defaultConditions(current);
  for (const patch of [{ duration: '' }, { walkingPreference: 'unknown' }, { atmosphere: [] }, { atmosphere: ['other'] }, { taxiPreference: null }]) {
    assert.throws(() => prepareTravelPreferences({ ...valid, ...patch }, current));
  }
});

test('nickname trims, validates and rejects empty, overlong or special-character names', () => {
  assert.equal(validateNickname('  포항 여행자  '), '포항 여행자');
  assert.equal(validateNickname('Walker123'), 'Walker123');
  for (const value of ['', '   ', '12345678901', '<script>', '여행자\n관리자', '🚶']) assert.throws(() => validateNickname(value));
});

test('new and legacy shared courses do not carry fabricated transit or metadata', () => {
  const original = { title: '내 코스', cost: '정보 없음', difficulty: '보통', duration: '3시간', steps: [{ spot: { id: 'a', lat: 36, lng: 129, transit: { duration: '15분' } }, duration: '약 1시간', transit: { type: 'walk' } }] };
  const payload = buildSharedCoursePayload(original);
  assert.equal(payload.steps[0].spotId, 'a');
  for (const key of ['cost', 'difficulty', 'duration', 'walking']) assert.equal(Object.hasOwn(payload, key), false);
  assert.equal(payload.steps[0].transit, undefined);
  assert.equal(payload.steps[0].spot.transit, undefined);
  assert.equal(original.steps[0].transit.type, 'walk');
  assert.equal(cleanSharedCoursePayload(original, 'user').duration, undefined);
  assert.equal(cleanSharedCoursePayload(original, null), original);
  assert.throws(() => buildSharedCoursePayload({ steps: [] }));
});

test('transit HTTP/network/JSON/empty errors never return demo routes and retry succeeds', async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const response of [
      async () => { throw new Error('Offline'); },
      async () => ({ ok: false, status: 503 }),
      async () => ({ ok: true, json: async () => { throw new SyntaxError('HTML'); } }),
      async () => ({ ok: true, json: async () => ({ stops: [], routes: [] }) }),
    ]) {
      globalThis.fetch = response;
      await assert.rejects(loadTransitGraph(), /길찾기 데이터를 불러오지 못했습니다/);
    }
    const realGraph = JSON.parse(await readFile(new URL('../public/data/pohang-transit-graph.json', import.meta.url), 'utf8'));
    let calls = 0;
    globalThis.fetch = async () => { calls++; return { ok: true, json: async () => realGraph }; };
    const [first, second] = await Promise.all([loadTransitGraph(), loadTransitGraph()]);
    assert.equal(first, second);
    assert.equal(first.isDemo, false);
    assert.ok(first.graph.stops.length > 100);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test('operational logging accepts only known anonymous event codes', async () => {
  const originalInfo = console.info;
  const entries = [];
  console.info = (message) => entries.push(JSON.parse(message));
  try {
    const accepted = await recordOperationalEvent(new Request('https://example.test/api/operational-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'transit_graph_load_failed' }),
    }));
    assert.equal(accepted.status, 204);
    assert.deepEqual(entries, [{ type: 'operational_event', event: 'transit_graph_load_failed', release: 'local' }]);

    for (const body of [
      { event: 'unknown_error' },
      { event: 'tour_spots_live_failed', coordinates: [36, 129] },
      { event: 'supabase_auth_failed', message: 'token=secret' },
    ]) {
      const rejected = await recordOperationalEvent(new Request('https://example.test/api/operational-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }));
      assert.equal(rejected.status, 400);
    }
    const wrongContentType = await recordOperationalEvent(new Request('https://example.test/api/operational-event', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ event: 'transit_graph_load_failed' }),
    }));
    assert.equal(wrongContentType.status, 415);
    assert.equal(entries.length, 1);
  } finally {
    console.info = originalInfo;
  }
});
