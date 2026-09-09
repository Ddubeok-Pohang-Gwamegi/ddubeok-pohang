import { searchKakaoPlaces, toSupplementaryErrorResponse } from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const result = await searchKakaoPlaces(params.get('query'), {
      lat: params.has('lat') ? params.get('lat') : undefined,
      lng: params.has('lng') ? params.get('lng') : undefined,
      radius: params.get('radius'),
      page: params.get('page'),
      size: params.get('size'),
    });
    const places = (result.places ?? []).filter((place) => {
      const address = `${place.address ?? ''} ${place.roadAddress ?? ''}`;
      const hasPohangAddress = /(?:경상북도|경북)\s*포항시|포항시/.test(address);
      const lat = Number(place.lat);
      const lng = Number(place.lng);
      const insidePohangBounds = Number.isFinite(lat) && Number.isFinite(lng)
        && lat >= 35.75 && lat <= 36.25 && lng >= 129.05 && lng <= 129.65;
      return hasPohangAddress && insidePohangBounds;
    });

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
