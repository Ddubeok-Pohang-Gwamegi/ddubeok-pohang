import {
  getHaeparangOverlapScores,
  getPohangWalkingCourses,
  SupplementaryApiError,
  toSupplementaryErrorResponse,
} from '../server/supplementary-api.mjs';

export async function GET() {
  try {
    const result = await getPohangWalkingCourses();
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}

export async function POST(request) {
  try {
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > 750_000) {
      throw new SupplementaryApiError('요청 크기가 너무 큽니다.', {
        code: 'INVALID_PARAMETER',
        status: 413,
      });
    }
    let payload;
    try {
      payload = await request.json();
    } catch {
      throw new SupplementaryApiError('요청 본문이 올바르지 않습니다.', {
        code: 'INVALID_PARAMETER',
        status: 400,
      });
    }
    const result = await getHaeparangOverlapScores(payload?.segments);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
