import { getKakaoWalkingRoute, toSupplementaryErrorResponse } from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const result = await getKakaoWalkingRoute(
      { lat: params.get('fromLat'), lng: params.get('fromLng'), name: params.get('fromName') },
      { lat: params.get('toLat'), lng: params.get('toLng'), name: params.get('toName') },
    );
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
