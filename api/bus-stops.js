import {
  getNearbyBusStops,
  getStopRoutes,
  searchBusStops,
  toSupplementaryErrorResponse,
} from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    let result;
    if (params.has('lat') || params.has('lng')) {
      result = await getNearbyBusStops(params.get('lat'), params.get('lng'));
    } else if (params.has('stopId')) {
      result = await getStopRoutes(params.get('stopId'));
    } else {
      result = await searchBusStops(params.get('query'));
    }
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=3600, stale-while-revalidate=86400' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
