import { getVerifiedOpenLicenseImage } from '../data/verifiedOpenLicenseImages';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';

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
    spots: payload.spots.filter(isValidSpot).map(applyVerifiedOpenLicenseImages),
  };
}

export function applyVerifiedOpenLicenseImages(spot) {
  if (!spot) return spot;
  const verified = getVerifiedOpenLicenseImage(spot.name);
  if (!verified) return spot;

  const existingGallery = [
    spot.image,
    spot.thumbnail,
    ...(Array.isArray(spot.gallery) ? spot.gallery : []),
  ].filter(Boolean);
  if (existingGallery.length > 0) return spot;

  const gallery = [...new Set(verified.images)];
  const primaryImage = verified.imageUrl || '';
  const verifiedCredits = verified.images.map((imageUrl) => ({
    imageUrl,
    title: verified.title,
    photographer: verified.author,
    provider: verified.provider ?? 'Wikimedia Commons',
    sourceUrl: verified.sourceUrl,
    license: verified.license,
    licenseUrl: verified.licenseUrl,
  }));

  return {
    ...spot,
    image: primaryImage,
    thumbnail: primaryImage,
    gallery,
    photoCredits: verifiedCredits,
  };
}

export function requiresOriginalImageAspect(spot) {
  if (!spot) return false;

  const conditions = [
    spot.copyrightType,
    ...(Array.isArray(spot.images) ? spot.images.map((image) => image?.copyrightType) : []),
    ...(Array.isArray(spot.photoCredits) ? spot.photoCredits.map((credit) => credit?.license) : []),
  ]
    .filter(Boolean)
    .map((value) => String(value).replace(/\s+/g, '').toLowerCase());

  return conditions.some((value) => (
    value === 'type3'
    || value === 'type4'
    || value.includes('제3유형')
    || value.includes('제4유형')
  ));
}

async function requestTourSpots() {
  // 먼저 live API 시도
  try {
    const payload = await fetchJson('/api/tour-spots');
    return validateList(payload);
  } catch (apiError) {
    reportOperationalEvent(OPERATIONAL_EVENTS.TOUR_SPOTS_LIVE_FAILED);
    console.warn('[tourSpots] Live API failed, falling back to static JSON:', apiError.message);
  }

  // fallback: 정적 JSON 파일 사용
  try {
    const payload = await fetchJson('/data/pohang-tour-spots.json');
    return { ...validateList(payload), source: 'fallback' };
  } catch (fallbackError) {
    reportOperationalEvent(OPERATIONAL_EVENTS.TOUR_SPOTS_FALLBACK_FAILED);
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

export async function enrichTourSpotImages(spot) {
  return applyVerifiedOpenLicenseImages(spot);
}

export async function loadTourSpotDetail(contentId, options = {}) {
  let detailPayload;
  try {
    const payload = await fetchJson(`/api/tour-spot-detail?id=${encodeURIComponent(contentId)}`);
    if (!payload?.spot) throw new Error('Invalid tour spot detail response');
    detailPayload = payload;
  } catch {
    reportOperationalEvent(OPERATIONAL_EVENTS.TOUR_SPOT_DETAIL_LIVE_FAILED);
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

  const spot = applyVerifiedOpenLicenseImages(detailPayload.spot);
  if (options.enrichImages === false) return { ...detailPayload, spot };

  return {
    ...detailPayload,
    spot: await enrichTourSpotImages(spot),
  };
}
