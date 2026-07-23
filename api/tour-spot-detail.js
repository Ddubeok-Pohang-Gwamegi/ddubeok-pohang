import { getTourSpotDetail, toErrorResponse } from '../server/tour-api.mjs';

export async function GET(request) {
  try {
    const id = new URL(request.url).searchParams.get('id');
    const result = await getTourSpotDetail(id);
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return Response.json(body, { status });
  }
}
