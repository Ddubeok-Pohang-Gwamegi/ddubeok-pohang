import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVEL_THRESHOLDS, XP_PER_FIRST_SPOT } from '../src/features/spotDiscovery/domain/level-policy.js';

const read = (path) => readFileSync(path, 'utf8');
const schema = read('supabase/migrations/20260918000000_spot_discovery_xp.sql');
const activitySchema = read('supabase/migrations/20260907071311_activity_and_service.sql');
const catalogMigration = read('supabase/migrations/20260918001000_spot_discovery_catalog.sql');
const app = read('src/App.jsx');
const map = read('src/pages/MapView.jsx');
const profile = read('src/pages/Profile.jsx');
const terms = read('src/pages/Terms.jsx');
const legalDocuments = read('src/content/legalDocuments.js');

for (const functionName of [
  'start_exploration_session',
  'append_exploration_samples',
  'get_exploration_candidates',
  'confirm_spot_visits',
  'stop_exploration_session',
  'get_exploration_summary',
]) {
  assert.match(schema, new RegExp(`create or replace function public\\.${functionName}\\b`, 'i'));
  assert.match(schema, new RegExp(`grant execute on function public\\.${functionName}\\(`, 'i'));
}

assert.match(`${activitySchema}\n${schema}`, /unique \(user_id, spot_id\)|user_spot_visits_user_spot_key/i);
assert.match(schema, /user_xp_history_user_event_key_key/i);
assert.match(schema, /awarded_count \* 20/i);
assert.equal(XP_PER_FIRST_SPOT, 20);
assert.deepEqual(LEVEL_THRESHOLDS.map((level) => level.requiredXp), [0, 60, 200, 500, 1000, 1800, 3000, 5000]);

const embeddedCatalog = catalogMigration.match(/\$catalog\$(\[.*\])\$catalog\$/s);
assert.ok(embeddedCatalog, 'catalog JSON block is missing');
const catalogRows = JSON.parse(embeddedCatalog[1]);
assert.equal(catalogRows.length, 344);
assert.equal(new Set(catalogRows.map((row) => row.clientSpotId)).size, 344);
assert.ok(catalogRows.every((row) => Number.isFinite(row.latitude) && Number.isFinite(row.longitude)));
assert.ok(catalogRows.every((row) => row.visitRadiusM > 0));

assert.match(app, /<SpotDiscoveryProvider>/);
assert.match(map, /spotDiscovery\.start\(\{ spots: tourSpots/);
assert.match(map, /SpotVisitCandidatePanel/);
assert.match(profile, /LEVEL_THRESHOLDS/);
assert.match(terms, /LOCATION_TERMS/);
assert.match(legalDocuments, /최대 24시간 보관/);
assert.doesNotMatch(map, /useLiveLocation/);

console.log('Spot discovery integration contract: OK');
