import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { normalizeSavedCourse, todayString } from '../lib/savedCourseItems';
import { useAuth } from './AuthProvider';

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

      // 실패하면 기기 저장 모드로 남는다. 서버 목록으로 바꾸면 비회원 데이터가 덮어써지기 때문이다.
      if (localItems.length > 0) {
        const { error } = await supabase
          .from(TABLE)
          .upsert(localItems.map((item) => toRow(userId, item)), {
            onConflict: 'user_id,course_key',
            ignoreDuplicates: true,
          });
        if (cancelled) return;
        if (error) {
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

    setItems((prev) => [item, ...prev.filter((existing) => existing.id !== item.id)]);
    if (!useRemote) return item;

    const { error } = await supabase
      .from(TABLE)
      .upsert(toRow(userId, item), { onConflict: 'user_id,course_key', ignoreDuplicates: true });
    if (error) {
      setItems((prev) => prev.filter((existing) => existing.id !== item.id));
      throw error;
    }
    return item;
  }, [useRemote, userId]);

  const removeCourse = useCallback(async (id) => {
    const removed = items.find((item) => item.id === id) ?? null;
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (!useRemote) return;

    const { error } = await supabase
      .from(TABLE)
      .delete()
      .eq('user_id', userId)
      .eq('course_key', id);
    if (error) {
      if (removed) setItems((prev) => [removed, ...prev]);
      throw error;
    }
  }, [items, useRemote, userId]);

  const value = useMemo(() => {
    const savedIds = new Set(items.map((item) => item.id));
    return {
      savedCourses: items,
      isSaved: (id) => savedIds.has(id),
      saveCourse,
      removeCourse,
      syncing,
      storage: useRemote ? 'account' : 'device',
    };
  }, [items, saveCourse, removeCourse, syncing, useRemote]);

  return <SavedCoursesContext.Provider value={value}>{children}</SavedCoursesContext.Provider>;
}

export function useSavedCourses() {
  const context = useContext(SavedCoursesContext);
  if (!context) {
    throw new Error('useSavedCourses는 SavedCoursesProvider 안에서만 사용할 수 있습니다.');
  }
  return context;
}
