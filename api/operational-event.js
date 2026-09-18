import { OPERATIONAL_EVENTS } from '../src/lib/operationalTelemetry.js';

export const ALLOWED_OPERATIONAL_EVENTS = new Set(Object.values(OPERATIONAL_EVENTS));

const MAX_BODY_BYTES = 256;

export async function POST(request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return Response.json({ error: 'JSON required' }, { status: 415 });
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return Response.json({ error: 'Payload too large' }, { status: 413 });
  }

  let payload;
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
      return Response.json({ error: 'Payload too large' }, { status: 413 });
    }
    payload = JSON.parse(body);
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (
    !payload
    || typeof payload !== 'object'
    || Object.keys(payload).length !== 1
    || !ALLOWED_OPERATIONAL_EVENTS.has(payload.event)
  ) {
    return Response.json({ error: 'Invalid event' }, { status: 400 });
  }

  // Do not add request headers, IPs, user identifiers, URLs, coordinates, or error text.
  console.info(JSON.stringify({
    type: 'operational_event',
    event: payload.event,
    release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || 'local',
  }));

  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store' },
  });
}
