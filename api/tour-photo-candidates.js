import { getPhotoCandidates, toSupplementaryErrorResponse } from '../server/supplementary-api.mjs';

export async function GET(request) {
  try {
    const keyword = new URL(request.url).searchParams.get('keyword');
    const result = await getPhotoCandidates(keyword);
    return Response.json(result, {
      headers: { 'Cache-Control': 's-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (error) {
    const { status, body } = toSupplementaryErrorResponse(error);
    return Response.json(body, { status });
  }
}
