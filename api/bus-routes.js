import {
  getBusRouteInfo,
  getBusRouteStops,
  searchBusRoutes,
  toSupplementaryErrorResponse,
} from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const routeId = params.get('routeId');
    const result = routeId
      ? await (params.get('include') === 'stops' ? getBusRouteStops(routeId) : getBusRouteInfo(routeId))
      : await searchBusRoutes(params.get('routeNumber'));
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=3600, stale-while-revalidate=86400' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
