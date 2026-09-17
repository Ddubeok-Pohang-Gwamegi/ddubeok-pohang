import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  applySpotPolicyOverlay,
  spotPolicyCoverageSummary,
  validateSpotPolicyOverlay,
} from '../domain/spot-policy-overlay.js';

const spots = JSON.parse(
  fs.readFileSync(new URL('../fixtures/spots.json', import.meta.url), 'utf8'),
);
const overlay = JSON.parse(
  fs.readFileSync(new URL('../fixtures/spot-policy-overrides.json', import.meta.url), 'utf8'),
);

test('a valid overlay reports coverage without modifying the catalog', () => {
  const original = structuredClone(spots);
  const validation = validateSpotPolicyOverlay(spots, overlay);
  assert.equal(validation.valid, true);
  assert.equal(validation.configuredSpotCount, 3);
  assert.deepEqual(validation.missingPolicySpotIds, ['ineligible-place']);
  assert.deepEqual(spots, original);
});

test('overlay application defaults unreviewed spots to ineligible', () => {
  const merged = applySpotPolicyOverlay(spots, overlay);
  const approved = merged.find((spot) => spot.id === 'seaside-center');
  const unreviewed = merged.find((spot) => spot.id === 'ineligible-place');
  assert.equal(approved.visitEligible, true);
  assert.equal(approved.visitRadiusM, 80);
  assert.equal(unreviewed.visitEligible, false);
  assert.equal(unreviewed.reviewStatus, 'pending');

  const summary = spotPolicyCoverageSummary(merged);
  assert.equal(summary.total, 4);
  assert.equal(summary.eligible, 1);
  assert.equal(summary.approved, 1);
  assert.equal(summary.pending, 2);
  assert.equal(summary.excluded, 1);
});

test('invalid policy combinations fail validation', () => {
  const validation = validateSpotPolicyOverlay(spots, {
    'seaside-center': {
      reviewStatus: 'pending',
      visitEligible: true,
      visitRadiusM: -10,
      verificationLatitude: 36,
    },
    unknown: {
      reviewStatus: 'excluded',
      visitEligible: true,
    },
  });
  assert.equal(validation.valid, false);
  assert.ok(validation.errors.some((error) => error.code === 'ELIGIBLE_NOT_APPROVED'));
  assert.ok(validation.errors.some((error) => error.code === 'INVALID_VISIT_RADIUS'));
  assert.ok(validation.errors.some((error) => error.code === 'INVALID_VERIFICATION_COORDINATE'));
  assert.ok(validation.errors.some((error) => error.code === 'EXCLUDED_MUST_BE_INELIGIBLE'));
  assert.deepEqual(validation.unknownPolicySpotIds, ['unknown']);
});
