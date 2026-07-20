import { getPohangWalkingCourses, toSupplementaryErrorResponse } from '../server/supplementary-api.mjs';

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
