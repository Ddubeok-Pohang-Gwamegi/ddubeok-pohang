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
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=600' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
