import { getTourSpots, toErrorResponse } from '../server/tour-api.mjs';
import { receiveOperationalEvent } from '../server/operational-event.mjs';

export async function POST(request) {
  return receiveOperationalEvent(request);
}

export async function GET() {
  try {
    const result = await getTourSpots();
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return Response.json(body, { status });
  }
}
