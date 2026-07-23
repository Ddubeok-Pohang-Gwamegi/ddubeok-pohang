import { getBusArrivals, toSupplementaryErrorResponse } from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const result = await getBusArrivals(params.get('stopId'), params.get('routeId'));
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=15, stale-while-revalidate=15' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
