import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { normalizeSavedCourse, todayString } from '../lib/savedCourseItems';
import { customCourseKey, sameCourseStops } from '../lib/courseIdentity';
import { useAuth } from './AuthProvider';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';

// 이전 버전(MapView 직접 저장)과 같은 키를 써서 기존 비회원 데이터를 그대로 이어받는다.
const STORAGE_KEY = 'savedCourses';
const TABLE = 'saved_courses';

function readLocal() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.map(normalizeSavedCourse).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writeLocal(items) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // 쓰기 실패는 무시 — 세션 내 상태는 유지된다.
  }
}

// 마이그레이션을 아직 적용하지 않은 DB에서도 앱이 동작하도록 기기 저장으로 되돌린다.
function isMissingTable(error) {
  return error?.code === '42P01' || error?.code === 'PGRST205';
}

function toRow(userId, item) {
  return { user_id: userId, course_key: item.id, payload: item };
}

const SavedCoursesContext = createContext(null);

/**
 * 저장한 코스의 단일 소스.
 *   - 비회원: localStorage
 *   - 로그인: Supabase saved_courses. 로그인 순간 기기에 있던 코스를 계정으로 옮긴다.
 */
export function SavedCoursesProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [items, setItems] = useState(() => (typeof window === 'undefined' ? [] : readLocal()));
  const [remoteReady, setRemoteReady] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const useRemote = Boolean(supabase && userId && remoteReady);

  useEffect(() => {
    if (authLoading) return undefined;

    if (!supabase || !userId) {
      setRemoteReady(false);
      setItems(readLocal());
      return undefined;
    }

    let cancelled = false;

    (async () => {
      setSyncing(true);
      const localItems = readLocal();
      const existingResult = await supabase.from(TABLE)
        .select('course_key, payload').eq('user_id', userId);
      if (cancelled) return;
      if (existingResult.error) {
        reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
        console.warn('[saved-courses] 계정 코스를 불러오지 못했습니다:', existingResult.error.message);
        setSyncing(false);
        return;
      }
      const existingItems = existingResult.data
        .map((row) => normalizeSavedCourse({ ...row.payload, id: row.course_key }))
        .filter(Boolean);
      const incoming = [];
      for (const item of localItems) {
        if (item.kind === 'custom') {
          if (existingItems.some((saved) => saved.kind === 'custom' && sameCourseStops(saved, item))
            || incoming.some((saved) => saved.kind === 'custom' && sameCourseStops(saved, item))) continue;
          try {
            incoming.push({ ...item, id: await customCourseKey(item) });
          } catch {
            incoming.push(item); // 오래된 기기 데이터는 잃지 않고 기존 키로 옮긴다.
          }
        } else if (!existingItems.some((saved) => saved.id === item.id)) {
          incoming.push(item);
        }
      }

      // 실패하면 기기 저장 모드로 남는다. 서버 목록으로 바꾸면 비회원 데이터가 덮어써지기 때문이다.
      if (incoming.length > 0) {
        const { error } = await supabase
          .from(TABLE)
          .upsert(incoming.map((item) => toRow(userId, item)), {
            onConflict: 'user_id,course_key',
            ignoreDuplicates: true,
          });
        if (cancelled) return;
        if (error) {
          reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
          console.warn(
            isMissingTable(error)
              ? '[saved-courses] saved_courses 테이블이 없어 기기에 저장합니다. 마이그레이션을 적용하세요.'
              : `[saved-courses] 기기 코스를 계정으로 옮기지 못했습니다: ${error.message}`,
          );
          setSyncing(false);
          return;
        }
      }

      const { data, error } = await supabase
        .from(TABLE)
        .select('course_key, payload, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (cancelled) return;
      setSyncing(false);

      if (error) {
        reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
        console.warn('[saved-courses] 저장한 코스를 불러오지 못했습니다:', error.message);
        return;
      }

      // 업로드와 조회가 모두 확인된 뒤에만 기기 사본을 비운다.
      writeLocal([]);
      setItems(
        data
          .map((row) => normalizeSavedCourse({ ...row.payload, id: row.course_key }))
          .filter(Boolean),
      );
      setRemoteReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, userId]);

  // 기기 저장 모드일 때만 localStorage에 반영한다.
  useEffect(() => {
    if (authLoading || useRemote || syncing) return;
    writeLocal(items);
  }, [authLoading, items, useRemote, syncing]);

  const saveCourse = useCallback(async (rawItem) => {
    const item = normalizeSavedCourse({ savedAt: todayString(), ...rawItem });
    if (!item) throw new Error('저장할 수 없는 코스입니다.');

    if (item.kind === 'custom') {
      item.id = await customCourseKey(item);
      if (items.some((existing) => existing.kind === 'custom' && sameCourseStops(existing, item))) {
        throw new Error('같은 장소와 방문 순서의 코스가 이미 저장돼 있습니다.');
      }
      if (useRemote) {
        const { data, error } = await supabase.from(TABLE)
          .select('course_key, payload').eq('user_id', userId);
        if (error) {
          reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
          throw error;
        }
        if (data.some((row) => sameCourseStops(row.payload, item))) {
          throw new Error('같은 장소와 방문 순서의 코스가 이미 저장돼 있습니다.');
        }
      }
    }

    if (!useRemote) {
      setItems((prev) => [item, ...prev.filter((existing) => existing.id !== item.id)]);
      return item;
    }

    const { data, error } = await supabase
      .from(TABLE)
      .upsert(toRow(userId, item), { onConflict: 'user_id,course_key', ignoreDuplicates: true })
      .select('course_key');
    if (error) {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
      throw error;
    }
    if (item.kind === 'custom' && !data?.length) {
      throw new Error('같은 장소와 방문 순서의 코스가 이미 저장돼 있습니다.');
    }
    setItems((prev) => [item, ...prev.filter((existing) => existing.id !== item.id)]);
    return item;
  }, [items, useRemote, userId]);

  const removeCourse = useCallback(async (id) => {
    const removed = items.find((item) => item.id === id) ?? null;
    if (!useRemote) {
      setItems((prev) => prev.filter((item) => item.id !== id));
      return;
    }

    // 직접 만든 계정 코스는 연결된 공개 게시물과 하나의 RPC로 함께 지운다.
    // RPC 내부에서 auth.uid()와 course_key를 모두 검증하므로 다른 사용자의 코스는 삭제할 수 없다.
    if (removed?.kind === 'custom') {
      const { error } = await supabase.rpc('delete_my_saved_course_and_publication', { p_course_key: id });
      if (error) {
        reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
        throw error;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      return;
    }

    setItems((prev) => prev.filter((item) => item.id !== id));

    const { error } = await supabase
      .from(TABLE)
      .delete()
      .eq('user_id', userId)
      .eq('course_key', id);
    if (error) {
      if (removed) setItems((prev) => [removed, ...prev]);
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
      throw error;
    }
  }, [items, useRemote, userId]);

  // 코스의 장소 구성은 유지한 채 제목·설명·추천 체류시간 등 개인 메타데이터만 갱신한다.
  // 같은 course_key 행을 UPDATE하므로 편집이 새 코스 추가나 중복 검사로 취급되지 않는다.
  const updateCourse = useCallback(async (id, changes) => {
    const existing = items.find((item) => item.id === id);
    if (!existing) throw new Error('수정할 코스를 찾을 수 없습니다.');
    if (existing.kind !== 'custom') throw new Error('직접 만든 코스만 수정할 수 있습니다.');

    const next = normalizeSavedCourse({ ...existing, ...changes, id: existing.id, kind: 'custom' });
    if (!next) throw new Error('코스 정보를 저장할 수 없습니다.');

    setItems((current) => current.map((item) => (item.id === id ? next : item)));
    if (!useRemote) return next;

    const { error } = await supabase.from(TABLE)
      .update({ payload: next })
      .eq('user_id', userId)
      .eq('course_key', id);
    if (error) {
      setItems((current) => current.map((item) => (item.id === id ? existing : item)));
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED);
      throw error;
    }
    return next;
  }, [items, useRemote, userId]);

  const value = useMemo(() => {
    const savedIds = new Set(items.map((item) => item.id));
    return {
      savedCourses: items,
      isSaved: (id) => savedIds.has(id),
      saveCourse,
      removeCourse,
      updateCourse,
      syncing,
      storage: useRemote ? 'account' : 'device',
    };
  }, [items, saveCourse, removeCourse, updateCourse, syncing, useRemote]);

  return <SavedCoursesContext.Provider value={value}>{children}</SavedCoursesContext.Provider>;
}

export function useSavedCourses() {
  const context = useContext(SavedCoursesContext);
  if (!context) {
    throw new Error('useSavedCourses는 SavedCoursesProvider 안에서만 사용할 수 있습니다.');
  }
  return context;
}
