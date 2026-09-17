import assert from 'node:assert/strict';
import test from 'node:test';

import { createBoundedSampleBuffer } from '../domain/bounded-sample-buffer.js';

test('the offline buffer keeps the newest samples within its capacity', () => {
  const buffer = createBoundedSampleBuffer({ capacity: 3 });
  buffer.enqueue([{ id: 1 }, { id: 2 }]);
  const result = buffer.enqueue([{ id: 3 }, { id: 4 }]);

  assert.equal(result.dropped, 1);
  assert.deepEqual(buffer.snapshot().samples, [{ id: 2 }, { id: 3 }, { id: 4 }]);
  assert.equal(buffer.snapshot().droppedCount, 1);
});

test('failed upload batches can be restored to the front in order', () => {
  const buffer = createBoundedSampleBuffer({ capacity: 5 });
  buffer.enqueue([{ id: 1 }, { id: 2 }, { id: 3 }]);
  const batch = buffer.take(2);
  assert.deepEqual(batch, [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(buffer.snapshot().samples, [{ id: 3 }]);

  buffer.restoreFront(batch);
  assert.deepEqual(buffer.snapshot().samples, [{ id: 1 }, { id: 2 }, { id: 3 }]);
});
