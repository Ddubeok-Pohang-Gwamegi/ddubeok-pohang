import { OPERATIONAL_EVENTS } from '../src/lib/operationalTelemetry.js';

const allowed = new Set(Object.values(OPERATIONAL_EVENTS));
export async function receiveOperationalEvent(request, log = console.info) {
  const respond = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
  const origin = request.headers.get('origin');
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') return respond(403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return respond(415);
  if (Number(request.headers.get('content-length')) > 512) return respond(413);
  try {
    const reader = request.body?.getReader();
    if (!reader) return respond(400);
    const chunks = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 512) { await reader.cancel(); return respond(413); }
      chunks.push(value);
    }
    const buffer = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
    const payload = JSON.parse(new TextDecoder().decode(buffer));
    if (!payload || Object.keys(payload).length !== 1 || !allowed.has(payload.event)) return respond(400);
    // Never log the request, headers, IP, coordinates, user ID, URL or error text.
    log(JSON.stringify({ type: 'operational_event', event: payload.event,
      release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 40) || 'local' }));
    return respond(204);
  } catch { return respond(400); }
}
