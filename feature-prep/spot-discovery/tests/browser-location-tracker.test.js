import assert from 'node:assert/strict';
import test from 'node:test';

import { createBrowserLocationTracker } from '../adapters/browser-location-tracker.js';

function position(latitude, longitude, timestamp = 1_000) {
  return {
    timestamp,
    coords: {
      latitude,
      longitude,
      accuracy: 12,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: 18,
    },
  };
}

test('the tracker starts a high-accuracy watch and normalizes samples', () => {
  const samples = [];
  let watchSuccess;
  let clearedWatchId = null;
  let clearedIntervalId = null;
  const geolocation = {
    watchPosition(success, _error, options) {
      watchSuccess = success;
      assert.equal(options.enableHighAccuracy, true);
      return 7;
    },
    getCurrentPosition() {},
    clearWatch(id) { clearedWatchId = id; },
  };
  const tracker = createBrowserLocationTracker({
    geolocation,
    secureContext: true,
    onSample: (sample) => samples.push(sample),
    now: () => 2_000,
    setIntervalFn: () => 11,
    clearIntervalFn: (id) => { clearedIntervalId = id; },
  });

  tracker.start();
  assert.equal(tracker.isRunning(), true);
  watchSuccess(position(36, 129.4));
  assert.deepEqual(samples[0], {
    latitude: 36,
    longitude: 129.4,
    accuracyM: 12,
    altitudeM: null,
    altitudeAccuracyM: null,
    headingDegrees: null,
    speedMps: 18,
    observedAtMs: 1_000,
  });

  tracker.stop();
  assert.equal(clearedWatchId, 7);
  assert.equal(clearedIntervalId, 11);
  assert.equal(tracker.isRunning(), false);
});

test('the watchdog requests a fresh non-cached position after a stale watch', () => {
  let clock = 0;
  let watchdog;
  let freshRequestOptions;
  const geolocation = {
    watchPosition() { return 1; },
    getCurrentPosition(_success, _error, options) { freshRequestOptions = options; },
    clearWatch() {},
  };
  const tracker = createBrowserLocationTracker({
    geolocation,
    secureContext: true,
    onSample: () => {},
    now: () => clock,
    setIntervalFn: (callback) => { watchdog = callback; return 2; },
    clearIntervalFn: () => {},
    trackingPolicy: { staleWatchThresholdMs: 15_000 },
  });

  tracker.start();
  clock = 15_001;
  watchdog();
  assert.equal(freshRequestOptions.maximumAge, 0);
  tracker.stop();
});

test('tracking refuses insecure contexts', () => {
  const tracker = createBrowserLocationTracker({
    geolocation: {},
    secureContext: false,
    onSample: () => {},
  });
  assert.throws(() => tracker.start(), /SECURE_CONTEXT/);
});
