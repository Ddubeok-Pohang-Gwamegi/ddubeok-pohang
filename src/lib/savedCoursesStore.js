import { normalizeSavedCourse, todayString } from './savedCourseItems.js';
import { customCourseKey, sameCourseStops } from './courseIdentity.js';

// Each store belongs to one authentication session; pending work cannot outlive it.
export function createSavedCoursesStore({ userId, remote, readLocal, writeLocal, onError = () => {} }) {
  let state = { items: [], syncing: Boolean(userId), error: '', storage: userId ? 'account' : 'device' };
  let generation = 0;
  let active = false;
  let ready = false;
  const listeners = new Set();
  const locks = new Set();
  const publish = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  const assertCurrent = (version) => {
    if (!active || version !== generation) throw new Error('계정이 변경되었습니다. 현재 계정에서 다시 시도해 주세요.');
  };
  const assertReady = () => {
    assertCurrent(generation);
    if (!ready) throw new Error('저장한 코스를 먼저 불러와 주세요. 내 코스에서 다시 시도할 수 있습니다.');
  };
  const commit = (items) => {
    if (!userId) writeLocal(items);
    publish({ items });
  };
  const normalizeRows = (rows) => rows.map((row) => normalizeSavedCourse({ ...row.payload, id: row.course_key })).filter(Boolean);

  async function start() {
    const version = ++generation;
    active = true;
    ready = false;
    publish({ items: [], syncing: true, error: '' });
    try {
      const localItems = readLocal();
      if (!userId) {
        ready = true;
        publish({ items: localItems, syncing: false });
        return;
      }
      if (!remote) throw new Error('계정 저장소에 연결할 수 없습니다.');
      const existing = normalizeRows(await remote.list(userId));
      assertCurrent(version);
      const incoming = [];
      for (const item of localItems) {
        if (item.kind === 'custom') {
          if ([...existing, ...incoming].some((saved) => saved.kind === 'custom' && sameCourseStops(saved, item))) continue;
          incoming.push({ ...item, id: await customCourseKey(item) });
          assertCurrent(version);
        } else if (!existing.some((saved) => saved.id === item.id)) incoming.push(item);
      }
      if (incoming.length) {
        await remote.import(userId, incoming);
        assertCurrent(version);
      }
      const items = incoming.length ? normalizeRows(await remote.list(userId)) : existing;
      assertCurrent(version);
      // Preserve device changes made by another tab while importing.
      const imported = new Map(localItems.map((item) => [item.id, JSON.stringify(item)]));
      writeLocal(readLocal().filter((item) => imported.get(item.id) !== JSON.stringify(item)));
      ready = true;
      publish({ items, syncing: false });
    } catch (error) {
      if (!active || version !== generation) return;
      onError();
      publish({ syncing: false, error: error.message || '코스를 불러오지 못했습니다. 다시 시도해 주세요.' });
    }
  }

  async function mutate(key, action) {
    assertReady();
    if (locks.has(key)) throw new Error('이 코스를 처리하고 있습니다. 잠시 후 다시 시도해 주세요.');
    const version = generation;
    locks.add(key);
    try {
      return await action(() => assertCurrent(version));
    } catch (error) {
      if (active && version === generation) onError();
      throw error;
    } finally {
      locks.delete(key);
    }
  }

  return {
    getSnapshot: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    start,
    stop() {
      active = false;
      ready = false;
      generation += 1;
      publish({ items: [], syncing: true, error: '' });
    },
    async saveCourse(rawItem) {
      assertReady();
      const version = generation;
      const item = normalizeSavedCourse({ savedAt: todayString(), ...rawItem });
      if (!item) throw new Error('저장할 수 없는 코스입니다.');
      if (item.kind === 'custom') item.id = await customCourseKey(item);
      assertCurrent(version);
      return mutate(item.id, async (check) => {
        if (item.kind === 'custom' && state.items.some((saved) => saved.kind === 'custom' && sameCourseStops(saved, item))) {
          throw new Error('같은 장소와 방문 순서의 코스가 이미 저장돼 있습니다.');
        }
        if (userId) {
          const rows = await remote.save(userId, item);
          check();
          if (item.kind === 'custom' && !rows.length) throw new Error('같은 장소와 방문 순서의 코스가 이미 저장돼 있습니다.');
        }
        check();
        commit([item, ...state.items.filter((saved) => saved.id !== item.id)]);
        return item;
      });
    },
    removeCourse(id) {
      return mutate(id, async (check) => {
        const item = state.items.find((saved) => saved.id === id);
        if (!item) throw new Error('삭제할 코스를 찾을 수 없습니다.');
        if (userId) await remote.remove(userId, item);
        check();
        commit(state.items.filter((saved) => saved.id !== id));
      });
    },
    updateCourse(id, changes) {
      return mutate(id, async (check) => {
        const existing = state.items.find((saved) => saved.id === id);
        if (!existing || existing.kind !== 'custom') throw new Error('수정할 개인 코스를 찾을 수 없습니다.');
        const next = normalizeSavedCourse({ ...existing, ...changes, id, kind: 'custom' });
        if (!next) throw new Error('코스 정보를 저장할 수 없습니다.');
        if (userId) {
          const rows = await remote.update(userId, next);
          check();
          if (rows.length !== 1) throw new Error('서버에서 코스를 찾을 수 없습니다. 목록을 다시 불러와 주세요.');
        }
        check();
        commit(state.items.map((saved) => saved.id === id ? next : saved));
        return next;
      });
    },
  };
}
