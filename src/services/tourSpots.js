import { getVerifiedOpenLicenseImage } from '../data/verifiedOpenLicenseImages';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';
import { searchAdditionalPlaces } from './supplementaryApis';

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

const spotCache = new Map();
const SESSION_CACHE_KEY = 'ddubeok.spot-cache.v1';

export function rememberSpot(spot) {
  if (!spot?.id) return spot;
  spotCache.set(String(spot.id), spot);
  if (spot.contentId) spotCache.set(String(spot.contentId), spot);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const existing = JSON.parse(window.sessionStorage.getItem(SESSION_CACHE_KEY) || '{}');
      existing[String(spot.id)] = spot;
      if (spot.contentId) existing[String(spot.contentId)] = spot;
      window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(existing));
    }
  } catch {
    // sessionStorage가 비활성화된 환경에서도 메모리 맵은 유지
  }
  return spot;
}

export function getRememberedSpot(id) {
  if (!id) return null;
  const key = String(id);
  if (spotCache.has(key)) return spotCache.get(key);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const existing = JSON.parse(window.sessionStorage.getItem(SESSION_CACHE_KEY) || '{}');
      if (existing[key]) {
        spotCache.set(key, existing[key]);
        return existing[key];
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function normalizeCategoryLabel(categoryName) {
  if (!categoryName || typeof categoryName !== 'string') return '일반 장소';
  const parts = categoryName.split('>').map((s) => s.trim()).filter(Boolean);
  if (parts.length > 0) {
    return parts[parts.length - 1];
  }
  return categoryName.trim() || '일반 장소';
}

export function normalizeKakaoSpot(place) {
  if (!place) return null;
  const rawId = String(place.placeId ?? place.place_id ?? place.id ?? '').replace(/^kakao-/, '');
  const id = `kakao-${rawId}`;
  const categoryRaw = place.category ?? place.category_name ?? place.category_group_name ?? '';
  const categoryLabel = place.categoryLabel ?? normalizeCategoryLabel(categoryRaw);
  const roadAddress = place.roadAddress ?? place.road_address_name ?? '';
  const landAddress = place.landAddress ?? place.address_name ?? '';
  const address = roadAddress || place.address || landAddress || '';
  const phone = place.phone ?? '';
  const placeUrl = place.placeUrl ?? place.place_url ?? '';
  const lat = Number(place.lat ?? place.y);
  const lng = Number(place.lng ?? place.x);

  return {
    id,
    contentId: rawId,
    kakaoPlaceId: rawId,
    detailContentId: null,
    name: place.name ?? place.place_name ?? '',
    address,
    roadAddress,
    landAddress,
    lat,
    lng,
    type: 'general_spot',
    category: categoryRaw,
    categoryLabel,
    tags: [],
    description: '',
    phone,
    telephone: phone,
    placeUrl,
    image: place.image ?? '',
    source: 'kakao',
  };
}

export async function searchKakaoPlaces(query, options = {}) {
  const payload = await searchAdditionalPlaces(query, options);
  const spots = (payload.places ?? [])
    .map(normalizeKakaoSpot)
    .filter((spot) => spot && Number.isFinite(spot.lat) && Number.isFinite(spot.lng));
  return {
    ...payload,
    spots,
  };
}

export function mergeSpotDetail(baseSpot, detail) {
  if (!baseSpot && !detail) return null;
  if (!baseSpot) return detail;
  if (!detail) return baseSpot;

  const merged = { ...baseSpot };
  for (const [key, value] of Object.entries(detail)) {
    if (value !== undefined && value !== null && value !== '') {
      if (Array.isArray(value)) {
        if (value.length > 0) merged[key] = value;
      } else if (typeof value === 'object') {
        merged[key] = { ...(merged[key] ?? {}), ...value };
      } else {
        merged[key] = value;
      }
    }
  }

  merged.id = baseSpot.id ?? merged.id;
  merged.name = merged.name || baseSpot.name || '';
  merged.lat = Number.isFinite(merged.lat) ? merged.lat : baseSpot.lat;
  merged.lng = Number.isFinite(merged.lng) ? merged.lng : baseSpot.lng;
  merged.categoryLabel = merged.categoryLabel || baseSpot.categoryLabel || '일반 장소';
  merged.phone = merged.telephone || merged.phone || baseSpot.phone || baseSpot.telephone || '';
  merged.telephone = merged.phone;
  merged.placeUrl = merged.placeUrl || baseSpot.placeUrl || '';

  return merged;
}
