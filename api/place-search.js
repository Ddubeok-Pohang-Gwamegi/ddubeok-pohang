import { searchKakaoPlaces, toSupplementaryErrorResponse } from '../server/supplementary-api.mjs';

function filterPohangPlaces(placesList) {
  return (placesList ?? []).filter((place) => {
    const address = `${place.address ?? ''} ${place.roadAddress ?? ''}`;
    const hasPohangAddress = /(?:경상북도|경북)?\s*포항시|포항시/.test(address);
    const lat = Number(place.lat);
    const lng = Number(place.lng);
    const insidePohangBounds = Number.isFinite(lat) && Number.isFinite(lng)
      && lat >= 35.75 && lat <= 36.35 && lng >= 129.05 && lng <= 129.65;
    return hasPohangAddress && insidePohangBounds;
  });
}

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const rawQuery = (params.get('query') ?? '').trim();
    const options = {
      lat: params.has('lat') ? params.get('lat') : undefined,
      lng: params.has('lng') ? params.get('lng') : undefined,
      radius: params.get('radius'),
      page: params.get('page'),
      size: params.get('size') || '15',
    };

    let result = await searchKakaoPlaces(rawQuery, options);
    let places = filterPohangPlaces(result.places);

    // 검색 결과가 0건이고 검색어에 '포항'이 없으면 '포항 + 검색어'로 폴백 검색
    if (places.length === 0 && !rawQuery.includes('포항')) {
      try {
        const fallbackResult = await searchKakaoPlaces(`포항 ${rawQuery}`, options);
        const fallbackPlaces = filterPohangPlaces(fallbackResult.places);
        if (fallbackPlaces.length > 0) {
          places = fallbackPlaces;
          result = fallbackResult;
        }
      } catch {
        // fallback 실패 시 원본 빈 결과 반환
      }
    }

    return Response.json({
      ...result,
      places,
      totalCount: places.length,
    }, {
      headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=600' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
