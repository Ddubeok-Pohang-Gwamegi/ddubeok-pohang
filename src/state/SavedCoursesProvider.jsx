import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';
import { normalizeSavedCourse } from '../lib/savedCourseItems';
import { createSavedCoursesStore } from '../lib/savedCoursesStore';
import { useAuth } from './AuthProvider';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';

const STORAGE_KEY = 'savedCourses';
const TABLE = 'saved_courses';
const SavedCoursesContext = createContext(null);
const readLocal = () => {
  if (typeof window === 'undefined') return [];
  const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
  if (!Array.isArray(parsed)) throw new Error('기기에 저장된 코스를 읽을 수 없습니다.');
  return parsed.map(normalizeSavedCourse).filter(Boolean);
};
const writeLocal = (items) => window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
const unwrap = ({ data, error }) => { if (error) throw error; return data; };
const toRow = (userId, item) => ({ user_id: userId, course_key: item.id, payload: item });
const remote = supabase && {
  async list(userId) {
    return unwrap(await supabase.from(TABLE).select('course_key, payload').eq('user_id', userId).order('created_at', { ascending: false }));
  },
  async import(userId, items) {
    unwrap(await supabase.from(TABLE).upsert(items.map((item) => toRow(userId, item)), { onConflict: 'user_id,course_key', ignoreDuplicates: true }));
  },
  async save(userId, item) {
    return unwrap(await supabase.from(TABLE).upsert(toRow(userId, item), { onConflict: 'user_id,course_key', ignoreDuplicates: true }).select('course_key'));
  },
  async update(userId, item) {
    return unwrap(await supabase.from(TABLE).update({ payload: item }).eq('user_id', userId).eq('course_key', item.id).select('course_key'));
  },
  async remove(userId, item) {
    if (item.kind === 'custom') {
      unwrap(await supabase.rpc('delete_my_saved_course_and_publication_for_user', { p_course_key: item.id, p_expected_user_id: userId }));
    } else {
      const rows = unwrap(await supabase.from(TABLE).delete().eq('user_id', userId).eq('course_key', item.id).select('course_key'));
      if (rows.length !== 1) throw new Error('서버에서 코스를 찾을 수 없습니다. 목록을 다시 불러와 주세요.');
    }
  },
};

function SessionSavedCoursesProvider({ userId, authLoading, children }) {
  const [store] = useState(() => createSavedCoursesStore({
    userId, remote, readLocal, writeLocal,
    onError: () => reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SAVED_COURSES_FAILED),
  }));
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => {
    if (authLoading) return undefined;
    // Auth events invalidate pending work before React commits the new account.
    const subscription = supabase?.auth.onAuthStateChange((_event, session) => {
      if ((session?.user?.id ?? null) !== userId) store.stop();
    });
    void store.start();
    return () => { subscription?.data.subscription.unsubscribe(); store.stop(); };
  }, [store, userId, authLoading]);
  return <SavedCoursesContext.Provider value={{
    savedCourses: state.items,
    isSaved: (id) => state.items.some((item) => item.id === id),
    saveCourse: store.saveCourse, removeCourse: store.removeCourse, updateCourse: store.updateCourse,
    syncing: authLoading || state.syncing, storage: state.storage, error: state.error, retry: store.start,
  }}>{children}</SavedCoursesContext.Provider>;
}

export function SavedCoursesProvider({ children }) {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  return <SessionSavedCoursesProvider key={loading ? 'loading' : userId ?? 'guest'} userId={userId} authLoading={loading}>{children}</SessionSavedCoursesProvider>;
}

export function useSavedCourses() {
  const context = useContext(SavedCoursesContext);
  if (!context) throw new Error('useSavedCourses는 SavedCoursesProvider 안에서만 사용할 수 있습니다.');
  return context;
}
