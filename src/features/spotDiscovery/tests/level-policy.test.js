import assert from 'node:assert/strict';
import test from 'node:test';

import {
  LEVEL_THRESHOLDS,
  applyConfirmationResults,
  applyFirstSpotAwards,
  levelForTotalXp,
  levelSummary,
  xpForNewSpotCount,
} from '../domain/level-policy.js';

test('first spot XP is awarded at a fixed rate', () => {
  assert.equal(xpForNewSpotCount(0), 0);
  assert.equal(xpForNewSpotCount(4), 80);
  assert.throws(() => xpForNewSpotCount(-1), /non-negative integer/);
  assert.throws(() => xpForNewSpotCount(1.5), /non-negative integer/);
});

test('every level threshold changes at the exact boundary', () => {
  for (const threshold of LEVEL_THRESHOLDS.slice(1)) {
    assert.equal(levelForTotalXp(threshold.requiredXp - 1).level, threshold.level - 1);
    assert.equal(levelForTotalXp(threshold.requiredXp).level, threshold.level);
  }
});

test('one award can jump directly to the final reached level', () => {
  const result = applyFirstSpotAwards(4_980, 3);
  assert.equal(result.awardedXp, 60);
  assert.equal(result.previous.level, 7);
  assert.equal(result.next.level, 8);
  assert.equal(result.next.totalXp, 5_040);
});

test('XP continues accumulating after level 8', () => {
  const summary = levelSummary(6_880);
  assert.equal(summary.level, 8);
  assert.equal(summary.totalXp, 6_880);
  assert.equal(summary.nextLevelXp, null);
  assert.equal(summary.xpToNextLevel, null);
  assert.equal(summary.progress, 1);
  assert.equal(summary.isMaxLevel, true);
});

test('batch confirmation awards only unique AWARDED spot results', () => {
  const result = applyConfirmationResults(180, [
    { spotId: 'a', status: 'AWARDED' },
    { spotId: 'a', status: 'AWARDED' },
    { spotId: 'b', status: 'ALREADY_VISITED' },
    { spotId: 'c', status: 'AWARDED' },
  ]);
  assert.equal(result.newSpotCount, 2);
  assert.equal(result.awardedXp, 40);
  assert.equal(result.next.totalXp, 220);
  assert.deepEqual(result.awardedSpotIds, ['a', 'c']);
  assert.equal(result.countsByStatus.AWARDED, 3);
  assert.equal(result.countsByStatus.ALREADY_VISITED, 1);
});
