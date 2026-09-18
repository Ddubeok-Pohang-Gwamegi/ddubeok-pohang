import test from 'node:test';
import assert from 'node:assert/strict';
import { createOperationalReporter } from '../src/lib/operationalTelemetry.js';
import { receiveOperationalEvent } from '../server/operational-event.mjs';

test('reporter allows known names, throttles per event and swallows transport failures', async () => {
  const events = [];
  let time = 0;
  const report = createOperationalReporter({ now: () => time, send: (event) => { events.push(event); return Promise.reject(new Error('offline')); } });
  report('secret'); report('app_render_failed'); report('app_render_failed');
  time = 60_000; report('app_render_failed');
  await Promise.resolve();
  assert.deepEqual(events, ['app_render_failed', 'app_render_failed']);
});
const request = (body, headers = {}) => new Request('https://example.test/api/tour-spots', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body,
});
test('receiver logs only the allowed event and release metadata', async () => {
  const logs = [];
  const response = await receiveOperationalEvent(request('{"event":"app_render_failed"}'), (line) => logs.push(JSON.parse(line)));
  assert.equal(response.status, 204);
  assert.deepEqual(Object.keys(logs[0]).sort(), ['event', 'release', 'type']);
});
test('receiver rejects extra personal data, unknown events, malformed and oversized bodies', async () => {
  for (const body of ['{"event":"app_render_failed","userId":"private"}', '{"event":"unknown"}', '{', 'null', 'x'.repeat(513)]) {
    const response = await receiveOperationalEvent(request(body), () => assert.fail('must not log rejected data'));
    assert.ok([400, 413].includes(response.status));
  }
  assert.equal((await receiveOperationalEvent(request('{}', { origin: 'https://other.test' }))).status, 403);
});
