import test from 'node:test';
import assert from 'node:assert/strict';
import { createSavedCoursesStore } from '../src/lib/savedCoursesStore.js';

const course = (id = 'custom-a') => ({ id, kind: 'custom', title: 'original', steps: [{ spotId: 'spot-a' }] });
const rows = (items) => items.map((payload) => ({ course_key: payload.id, payload }));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
function fixture(options = {}) {
  let local = options.local ?? [];
  const remote = {
    list: async () => rows([course()]), import: async () => {}, save: async () => [{}],
    update: async () => [{}], remove: async () => {}, ...options.remote,
  };
  const store = createSavedCoursesStore({ userId: 'A', readLocal: () => local,
    writeLocal: (items) => { local = items; }, ...options, remote });
  return { store, remote, local: () => local, setLocal: (items) => { local = items; } };
}

test('account load failure stays blocked and retry restores account data', async () => {
  const f = fixture({ remote: { list: async () => { throw new Error('offline'); } } });
  await f.store.start();
  assert.equal(f.store.getSnapshot().storage, 'account');
  assert.equal(f.store.getSnapshot().error, 'offline');
  await assert.rejects(f.store.saveCourse(course()), /불러와/);
  f.remote.list = async () => rows([course()]);
  await f.store.start();
  assert.equal(f.store.getSnapshot().items.length, 1);
});
test('late account A load cannot repopulate state after logout', async () => {
  const pending = deferred();
  const f = fixture({ remote: { list: () => pending.promise } });
  const started = f.store.start();
  f.store.stop();
  pending.resolve(rows([course()]));
  await started;
  assert.deepEqual(f.store.getSnapshot().items, []);
});
for (const operation of ['update', 'remove', 'save']) {
  test(`late ${operation} response is rejected after account switch`, async () => {
    const pending = deferred();
    const f = fixture({ remote: { [operation]: () => pending.promise } });
    await f.store.start();
    const action = operation === 'update' ? f.store.updateCourse('custom-a', { title: 'changed' })
      : operation === 'remove' ? f.store.removeCourse('custom-a')
      : f.store.saveCourse({ kind: 'course', courseId: 'other' });
    const rejected = assert.rejects(action, /계정이 변경/);
    f.store.stop();
    pending.resolve([{}]);
    await rejected;
    assert.deepEqual(f.store.getSnapshot().items, []);
  });
}
test('zero-row update fails and preserves the original item', async () => {
  const f = fixture({ remote: { update: async () => [] } });
  await f.store.start();
  await assert.rejects(f.store.updateCourse('custom-a', { title: 'changed' }), /서버에서 코스/);
  assert.equal(f.store.getSnapshot().items[0].title, 'original');
});
test('failed mutation preserves data; same-course concurrent mutation is blocked', async () => {
  const pending = deferred();
  const f = fixture({ remote: { update: () => pending.promise } });
  await f.store.start();
  const update = f.store.updateCourse('custom-a', { title: 'changed' });
  await assert.rejects(f.store.removeCourse('custom-a'), /처리하고/);
  const rejected = assert.rejects(update, /offline/);
  pending.reject(new Error('offline'));
  await rejected;
  assert.equal(f.store.getSnapshot().items[0].title, 'original');
});
test('device quota failure is not reported as a successful save', async () => {
  const f = fixture({ userId: null, writeLocal: () => { throw new Error('quota'); } });
  await f.store.start();
  await assert.rejects(f.store.saveCourse({ kind: 'course', courseId: 'other' }), /quota/);
  assert.deepEqual(f.store.getSnapshot().items, []);
});
test('failed import keeps the device copy and blocks account writes', async () => {
  const f = fixture({ local: [{ kind: 'course', courseId: 'other', id: 'course-other' }], remote: {
    import: async () => { throw new Error('offline'); },
  } });
  await f.store.start();
  assert.equal(f.local().length, 1);
  assert.equal(f.store.getSnapshot().error, 'offline');
});
test('another tab addition survives successful import', async () => {
  const pending = deferred();
  const first = { kind: 'course', courseId: 'first', id: 'course-first' };
  const second = { kind: 'course', courseId: 'second', id: 'course-second' };
  let lists = 0;
  const f = fixture({ local: [first], remote: { list: async () => ++lists === 1 ? [] : rows([first]), import: () => pending.promise } });
  const started = f.store.start();
  await Promise.resolve();
  f.setLocal([first, second]);
  pending.resolve();
  await started;
  assert.deepEqual(f.local(), [second]);
});
test('effect restart ignores the first in-flight load', async () => {
  const pending = deferred();
  const f = fixture({ remote: { list: () => pending.promise } });
  const first = f.store.start();
  f.store.stop();
  f.remote.list = async () => rows([course('custom-new')]);
  await f.store.start();
  pending.resolve(rows([course('custom-old')]));
  await first;
  assert.equal(f.store.getSnapshot().items[0].id, 'custom-new');
});
