import { getRelatedSpotCandidates, toSupplementaryErrorResponse } from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const keyword = new URL(request.url).searchParams.get('keyword');
    const result = await getRelatedSpotCandidates(keyword);
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=3600, stale-while-revalidate=86400' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
