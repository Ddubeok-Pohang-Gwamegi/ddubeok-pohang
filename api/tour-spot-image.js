import {
  getTourSpotImageMatch,
  toSupplementaryErrorResponse,
} from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const result = await getTourSpotImageMatch({
      name: params.get('name'),
      district: params.get('district'),
      lat: params.get('lat'),
      lng: params.get('lng'),
    });
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
