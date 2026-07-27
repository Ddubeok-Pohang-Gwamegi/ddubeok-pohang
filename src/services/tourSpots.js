import { loadPhotoCandidates } from './supplementaryApis';

let listRequest;
let fallbackDetailsRequest;

async function fetchJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${url}`);
  }
  return response.json();
}

function isValidSpot(spot) {
  return (
    spot &&
    typeof spot.id === 'string' &&
    typeof spot.name === 'string' &&
    Number.isFinite(spot.lat) &&
    Number.isFinite(spot.lng)
  );
}

function validateList(payload) {
  if (!payload || !Array.isArray(payload.spots)) {
    throw new Error('Invalid tour spot response');
  }
  return {
    ...payload,
    spots: payload.spots.filter(isValidSpot),
  };
}

async function requestTourSpots() {
  // 먼저 live API 시도
  try {
    const payload = await fetchJson('/api/tour-spots');
    return validateList(payload);
  } catch (apiError) {
    console.warn('[tourSpots] Live API failed, falling back to static JSON:', apiError.message);
  }

  // fallback: 정적 JSON 파일 사용
  try {
    const payload = await fetchJson('/data/pohang-tour-spots.json');
    return { ...validateList(payload), source: 'fallback' };
  } catch (fallbackError) {
    console.error('[tourSpots] Fallback JSON also failed:', fallbackError.message);
    throw fallbackError;
  }
}

export function resetTourSpotsCache() {
  listRequest = undefined;
}

export function loadTourSpots() {
  if (!listRequest) {
    listRequest = requestTourSpots().catch((error) => {
      listRequest = undefined; // 실패 시 캐시 비워서 재시도 가능
      throw error;
    });
  }
  return listRequest;
}


async function loadFallbackDetails() {
  if (!fallbackDetailsRequest) {
    fallbackDetailsRequest = fetchJson('/data/pohang-tour-spot-details.json').catch((error) => {
      fallbackDetailsRequest = undefined;
      throw error;
    });
  }
  return fallbackDetailsRequest;
}

export async function loadTourSpotDetail(contentId) {
  let detailPayload;
  try {
    const payload = await fetchJson(`/api/tour-spot-detail?id=${encodeURIComponent(contentId)}`);
    if (!payload?.spot) throw new Error('Invalid tour spot detail response');
    detailPayload = payload;
  } catch {
    const fallback = await loadFallbackDetails();
    const spot = fallback?.details?.[String(contentId)];
    if (!spot) throw new Error('Tour spot detail not found');
    detailPayload = {
      source: 'fallback',
      provider: fallback.provider,
      fetchedAt: fallback.generatedAt,
      spot,
    };
  }

  const currentGallery = Array.isArray(detailPayload.spot.gallery)
    ? detailPayload.spot.gallery.filter(Boolean)
    : [detailPayload.spot.image].filter(Boolean);
  if (currentGallery.length >= 4 || !detailPayload.spot.name) return detailPayload;

  try {
    const photoPayload = await loadPhotoCandidates(detailPayload.spot.name);
    const photoCandidates = (photoPayload.photos ?? []).filter((photo) => photo.imageUrl);
    const gallery = [...currentGallery, ...photoCandidates.map((photo) => photo.imageUrl)]
      .filter((url, index, all) => all.indexOf(url) === index)
      .slice(0, 12);
    return {
      ...detailPayload,
      spot: {
        ...detailPayload.spot,
        image: detailPayload.spot.image || gallery[0] || '',
        gallery,
        photoCredits: photoCandidates.map((photo) => ({
          imageUrl: photo.imageUrl,
          title: photo.title,
          photographer: photo.photographer,
          location: photo.location,
        })),
      },
    };
  } catch {
    return detailPayload;
  }
}
