import { mergeTrackingPolicy } from '../domain/sample-quality.js';

export const DEFAULT_GEOLOCATION_OPTIONS = Object.freeze({
  enableHighAccuracy: true,
  maximumAge: 5_000,
  timeout: 15_000,
});

function normalizePosition(position, fallbackNowMs) {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracyM: position.coords.accuracy,
    altitudeM: position.coords.altitude ?? null,
    altitudeAccuracyM: position.coords.altitudeAccuracy ?? null,
    headingDegrees: position.coords.heading ?? null,
    speedMps: position.coords.speed ?? null,
    observedAtMs: Number.isFinite(position.timestamp) ? position.timestamp : fallbackNowMs,
  };
}

export function createBrowserLocationTracker({
  geolocation = globalThis.navigator?.geolocation,
  secureContext = globalThis.isSecureContext,
  onSample,
  onError = () => {},
  now = () => Date.now(),
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  trackingPolicy = {},
  geolocationOptions = {},
  watchdogIntervalMs = 5_000,
} = {}) {
  if (typeof onSample !== 'function') throw new TypeError('onSample callback is required');

  const policy = mergeTrackingPolicy(trackingPolicy);
  const options = { ...DEFAULT_GEOLOCATION_OPTIONS, ...geolocationOptions };
  let watchId = null;
  let watchdogId = null;
  let lastReceivedAtMs = null;
  let refreshInFlight = false;

  const receivePosition = (position) => {
    const receivedAtMs = now();
    lastReceivedAtMs = receivedAtMs;
    refreshInFlight = false;
    onSample(normalizePosition(position, receivedAtMs));
  };

  const receiveError = (error) => {
    refreshInFlight = false;
    onError(error);
  };

  const requestFreshPosition = () => {
    if (refreshInFlight || watchId === null) return false;
    refreshInFlight = true;
    geolocation.getCurrentPosition(receivePosition, receiveError, {
      ...options,
      maximumAge: 0,
    });
    return true;
  };

  const start = () => {
    if (watchId !== null) return;
    if (!secureContext) throw new Error('LOCATION_REQUIRES_SECURE_CONTEXT');
    if (!geolocation?.watchPosition || !geolocation?.getCurrentPosition) {
      throw new Error('GEOLOCATION_UNAVAILABLE');
    }

    lastReceivedAtMs = now();
    watchId = geolocation.watchPosition(receivePosition, receiveError, options);
    watchdogId = setIntervalFn(() => {
      if (now() - lastReceivedAtMs >= policy.staleWatchThresholdMs) {
        requestFreshPosition();
      }
    }, watchdogIntervalMs);
  };

  const stop = () => {
    if (watchId !== null) geolocation?.clearWatch?.(watchId);
    if (watchdogId !== null) clearIntervalFn(watchdogId);
    watchId = null;
    watchdogId = null;
    refreshInFlight = false;
  };

  return {
    start,
    stop,
    requestFreshPosition,
    isRunning: () => watchId !== null,
  };
}
