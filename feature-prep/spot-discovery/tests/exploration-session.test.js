import assert from 'node:assert/strict';
import test from 'node:test';

import {
  EXPLORATION_STATUS,
  createExplorationState,
  explorationSessionReducer,
} from '../domain/exploration-session.js';

function startTracking() {
  let state = createExplorationState();
  state = explorationSessionReducer(state, { type: 'REQUEST_PERMISSION' });
  return explorationSessionReducer(state, {
    type: 'PERMISSION_GRANTED',
    sessionId: 'session-1',
  });
}

test('permission starts an authenticated exploration session state', () => {
  const state = startTracking();
  assert.equal(state.status, EXPLORATION_STATUS.TRACKING);
  assert.equal(state.permission, 'granted');
  assert.equal(state.sessionId, 'session-1');
});

test('offline samples are buffered and can be flushed', () => {
  let state = startTracking();
  state = explorationSessionReducer(state, { type: 'NETWORK_CHANGED', online: false });
  state = explorationSessionReducer(state, {
    type: 'SAMPLE_RECEIVED',
    sample: { latitude: 36, longitude: 129.4, observedAtMs: 1_000 },
  });
  assert.equal(state.bufferedSamples.length, 1);

  state = explorationSessionReducer(state, { type: 'BUFFER_FLUSHED' });
  assert.equal(state.bufferedSamples.length, 0);
});

test('stopping with candidates waits for batch confirmation', () => {
  let state = startTracking();
  state = explorationSessionReducer(state, {
    type: 'CANDIDATES_DETECTED',
    candidates: [{
      spotId: 'spot-1',
      detectionType: 'DIRECT_PROXIMITY',
      nearestDistanceM: 10,
      bestAccuracyM: 8,
      worstAccuracyM: 8,
      observedFromMs: 1_000,
      observedToMs: 1_000,
      confidence: 'HIGH',
    }],
  });
  state = explorationSessionReducer(state, { type: 'STOP' });
  assert.equal(state.status, EXPLORATION_STATUS.AWAITING_CONFIRMATION);

  state = explorationSessionReducer(state, {
    type: 'CONFIRMATION_COMPLETED',
    results: [{ spotId: 'spot-1', status: 'AWARDED' }],
  });
  assert.equal(state.status, EXPLORATION_STATUS.COMPLETED);
  assert.equal(state.candidatesBySpotId['spot-1'].status, 'AWARDED');
});

test('invalid state transitions fail loudly', () => {
  const state = createExplorationState();
  assert.throws(
    () => explorationSessionReducer(state, { type: 'SAMPLE_RECEIVED', sample: {} }),
    /not allowed/,
  );
});
