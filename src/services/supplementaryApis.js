import { getVerifiedOpenLicenseImageMatch } from '../data/verifiedOpenLicenseImages';

async function fetchJson(path) {
  const response = await fetch(path, { headers: { Accept: 'application/json' } });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `Request failed: ${response.status}`);
  }
  return payload;
}

async function postJson(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `Request failed: ${response.status}`);
  }
  return payload;
}

const inFlightRequests = new Map();
const liveResponseCache = new Map();

function fetchStableJson(path) {
  if (!inFlightRequests.has(path)) {
    const request = fetchJson(path).finally(() => inFlightRequests.delete(path));
    inFlightRequests.set(path, request);
  }
  return inFlightRequests.get(path);
}

function fetchLiveJson(path, ttlMs = 20_000, force = false) {
  if (force) liveResponseCache.delete(path);
  const cached = liveResponseCache.get(path);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = fetchJson(path).catch((error) => {
    if (liveResponseCache.get(path)?.promise === promise) liveResponseCache.delete(path);
    throw error;
  });
  liveResponseCache.set(path, { promise, expiresAt: Date.now() + ttlMs });
  return promise;
}

function withParams(path, params) {
  const searchParams = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  );
  return `${path}?${searchParams}`;
}

export function loadPhotoCandidates(keyword) {
  return fetchStableJson(withParams('/api/tour-photo-candidates', { keyword }));
}

export function loadTourSpotImageMatch(spot) {
  const verifiedMatch = getVerifiedOpenLicenseImageMatch(spot.name);
  if (verifiedMatch) return Promise.resolve(verifiedMatch);

  return fetchStableJson(withParams('/api/tour-spot-image', {
    name: spot.name,
    district: spot.district,
    lat: spot.lat,
    lng: spot.lng,
  }));
}

export function loadWalkingCourses() {
  return fetchStableJson('/api/walking-courses');
}

export function loadHaeparangOverlapScores(segments) {
  return postJson('/api/walking-courses', { segments });
}

export function loadRelatedSpotCandidates(keyword) {
  return fetchStableJson(withParams('/api/related-spots', { keyword }));
}

export function loadNearbyBusStops(lat, lng) {
  return fetchStableJson(withParams('/api/bus-stops', { lat, lng }));
}

export function findBusStops(query) {
  return fetchStableJson(withParams('/api/bus-stops', { query }));
}

export function loadStopRoutes(stopId) {
  return fetchStableJson(withParams('/api/bus-stops', { stopId }));
}

export function findBusRoutes(routeNumber) {
  return fetchStableJson(withParams('/api/bus-routes', { routeNumber }));
}

export function loadBusRoute(routeId) {
  return fetchStableJson(withParams('/api/bus-routes', { routeId }));
}

export function loadBusRouteStops(routeId) {
  return fetchStableJson(withParams('/api/bus-routes', { routeId, include: 'stops' }));
}

export function loadBusArrivals(stopId, routeId) {
  return fetchJson(withParams('/api/bus-arrivals', { stopId, routeId }));
}

export function loadRealtimeBusArrivals(stopId, routeId, { force = false } = {}) {
  return fetchLiveJson(withParams('/api/bus-arrivals', { stopId, routeId }), 60_000, force);
}

export function loadBusLocations(routeId, { force = false } = {}) {
  return fetchLiveJson(withParams('/api/bus-locations', { routeId }), 60_000, force);
}

export function searchAdditionalPlaces(query, options = {}) {
  return fetchStableJson(withParams('/api/place-search', { query, ...options }));
}

const walkingRouteCache = new Map();

export function loadKakaoWalkingRoute(origin, destination) {
  const params = {
    fromLat: origin?.lat,
    fromLng: origin?.lng,
    fromName: origin?.name,
    toLat: destination?.lat,
    toLng: destination?.lng,
    toName: destination?.name,
  };
  const key = JSON.stringify(params);
  if (!walkingRouteCache.has(key)) {
    const request = fetchStableJson(withParams('/api/walking-route', params)).catch((error) => {
      walkingRouteCache.delete(key);
      throw error;
    });
    walkingRouteCache.set(key, request);
  }
  return walkingRouteCache.get(key);
}
