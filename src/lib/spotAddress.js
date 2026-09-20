import { searchAdditionalPlaces } from '../services/supplementaryApis';

const addressCache = new Map();

function normalizePlaceName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[^0-9a-z가-힣]/g, '');
}

/**
 * 관광공사 데이터에 주소가 비어 있을 때만 카카오 장소검색으로 보완한다.
 * 같은 장소는 현재 세션에서 한 번만 요청하므로 상세와 지도 바텀시트가
 * 같은 결과를 재사용한다.
 */
export async function resolveSpotAddress(spot) {
  if (!spot || spot.address) return spot;

  const cacheKey = String(spot.id ?? spot.contentId ?? spot.name ?? '');
  if (!cacheKey || !spot.name) return spot;
  if (addressCache.has(cacheKey)) return addressCache.get(cacheKey);

  const request = searchAdditionalPlaces(spot.name, {
    lat: spot.lat,
    lng: spot.lng,
    radius: 5000,
    size: 5,
  })
    .then((payload) => {
      const targetName = normalizePlaceName(spot.name);
      const matchedPlace = (payload?.places ?? []).find((place) => {
        const placeName = normalizePlaceName(place.name);
        return placeName === targetName || placeName.includes(targetName) || targetName.includes(placeName);
      });

      return {
        ...spot,
        address: matchedPlace?.address || '',
        telephone: spot.telephone || spot.phone || matchedPlace?.phone || '',
        placeUrl: spot.placeUrl || matchedPlace?.placeUrl || '',
      };
    })
    .catch(() => {
      addressCache.delete(cacheKey);
      return spot;
    });

  addressCache.set(cacheKey, request);
  return request;
}
