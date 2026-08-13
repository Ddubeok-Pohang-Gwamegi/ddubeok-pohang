import { loadBusLocations, loadRealtimeBusArrivals } from './supplementaryApis';
import { filterApproachingVehicles } from '../lib/routing/vehicleDirection';

const REALTIME_WINDOW_SECONDS = 10 * 60;
const MAX_ARRIVAL_REQUESTS = 2;
const MAX_LOCATION_ROUTES = 1;
const REQUEST_CONCURRENCY = 2;

function secondsNow() {
  const now = new Date();
  return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
}

function circularDifferenceSeconds(left, right) {
  const difference = Math.abs(left - right);
  return Math.min(difference, 24 * 3600 - difference);
}

export function shouldUseRealtime(departAtSeconds) {
  return Number.isFinite(departAtSeconds)
    && circularDifferenceSeconds(departAtSeconds, secondsNow()) <= REALTIME_WINDOW_SECONDS;
}

async function mapWithConcurrency(items, mapper, concurrency = REQUEST_CONCURRENCY) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      try {
        results[index] = { status: 'fulfilled', value: await mapper(items[index]) };
      } catch (reason) {
        results[index] = { status: 'rejected', reason };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return results;
}

function uniqueBoardingRequests(plans, maxRequests = MAX_ARRIVAL_REQUESTS) {
  const requests = new Map();
  for (const plan of plans) {
    for (const leg of plan.legs ?? []) {
      if (leg.mode !== 'bus' || !leg.routeId || !leg.boardStop?.stopId) continue;
      const key = `${leg.boardStop.stopId}:${leg.routeId}`;
      if (!requests.has(key)) {
        requests.set(key, { stopId: leg.boardStop.stopId, routeId: leg.routeId });
      }
      if (requests.size >= maxRequests) return [...requests.values()];
    }
  }
  return [...requests.values()];
}

export async function loadRealtimeArrivalsForPlans(plans, { maxRequests = MAX_ARRIVAL_REQUESTS, force = false } = {}) {
  const requests = uniqueBoardingRequests(plans, maxRequests);
  const results = await mapWithConcurrency(
    requests,
    ({ stopId, routeId }) => loadRealtimeBusArrivals(stopId, routeId, { force }),
  );
  const arrivalsByStopId = {};
  let arrivalCount = 0;

  const fetchedAtValues = [];
  results.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    const stopId = requests[index].stopId;
    const arrivals = result.value.arrivals ?? [];
    if (!arrivalsByStopId[stopId]) arrivalsByStopId[stopId] = [];
    arrivalsByStopId[stopId].push(...arrivals);
    arrivalCount += arrivals.length;
    const fetchedAtMs = Date.parse(result.value.fetchedAt);
    if (Number.isFinite(fetchedAtMs)) fetchedAtValues.push(fetchedAtMs);
  });

  const observedAtMs = fetchedAtValues.length > 0 ? Math.max(...fetchedAtValues) : Date.now();
  const observedAt = new Date(observedAtMs);

  return {
    arrivalsByStopId,
    arrivalCount,
    requestedCount: requests.length,
    failedCount: results.filter((result) => result.status === 'rejected').length,
    observedAtMs,
    realtimeBaseSeconds: observedAt.getHours() * 3600
      + observedAt.getMinutes() * 60
      + observedAt.getSeconds(),
  };
}

export async function loadLocationsForPlan(plan, graph, { force = false } = {}) {
  const routeIds = [...new Set(
    (plan?.legs ?? [])
      .filter((leg) => leg.mode === 'bus' && leg.routeId)
      .map((leg) => leg.routeId),
  )].slice(0, MAX_LOCATION_ROUTES);
  const results = await mapWithConcurrency(routeIds, (routeId) => loadBusLocations(routeId, { force }));

  const vehicles = results.flatMap((result) => (
      result.status === 'fulfilled' ? result.value.vehicles ?? [] : []
    ));

  return {
    vehicles: filterApproachingVehicles(vehicles, plan, graph),
    observedCount: vehicles.length,
    failedCount: results.filter((result) => result.status === 'rejected').length,
    routeCount: routeIds.length,
  };
}
