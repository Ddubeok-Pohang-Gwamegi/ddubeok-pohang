const GRID_DEGREES = 0.02;
const COORDINATE_PRECISION = 6;

function coordinateKey(point) {
  return `${Number(point?.lat).toFixed(COORDINATE_PRECISION)}:${Number(point?.lng).toFixed(COORDINATE_PRECISION)}`;
}

function chunkId(point) {
  return `${Math.floor(Number(point.lat) / GRID_DEGREES)}_${Math.floor(Number(point.lng) / GRID_DEGREES)}`;
}

function walkEndpoints(plans) {
  return (plans ?? []).flatMap((plan) => (plan?.legs ?? [])
    .filter((leg) => leg.mode === 'walk' && leg.from && leg.to)
    .flatMap((leg) => [leg.from, leg.to]));
}

/**
 * 검증된 좌표쌍 lookup을 지역 chunk 단위로 지연 로드한다.
 * chunk가 아직 준비되지 않은 동안 resolver는 unknown을 반환하므로 기존 계산이 유지된다.
 */
export function createPedestrianLookup({ baseUrl = '/data/pedestrian-chunks' } = {}) {
  const pairs = new Map();
  const loading = new Map();
  const loaded = new Set();

  async function loadChunk(id) {
    if (loaded.has(id)) return;
    if (!loading.has(id)) {
      const request = fetch(`${baseUrl}/${id}.json`)
        .then((response) => {
          if (!response.ok) throw new Error(`pedestrian chunk ${id}: ${response.status}`);
          return response.json();
        })
        .then((payload) => {
          for (const [from, to, meters, coordinates] of payload.pairs ?? []) {
            pairs.set(`${from}>${to}`, { meters, coordinates });
          }
          loaded.add(id);
        })
        .catch(() => {});
      loading.set(id, request);
    }
    await loading.get(id);
  }

  return {
    resolve(from, to) {
      const match = pairs.get(`${coordinateKey(from)}>${coordinateKey(to)}`);
      if (!Number.isFinite(match?.meters)) return { status: 'unknown', reason: 'pedestrian-chunk-not-ready' };
      return {
        status: 'allowed',
        meters: match.meters,
        coordinates: match.coordinates,
        reason: 'verified-pedestrian-chunk',
      };
    },
    preloadPlans(plans) {
      const ids = new Set(walkEndpoints(plans).map(chunkId));
      return Promise.all([...ids].map(loadChunk));
    },
  };
}
