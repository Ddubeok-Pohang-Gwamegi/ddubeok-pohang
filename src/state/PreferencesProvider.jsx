import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';
import { readCourseConditions } from '../lib/courseRecommendation';
import { saveGuestTravelSettings } from '../lib/guestData';
import { DEFAULT_PREFERENCES, normalizePreferences, prepareTravelPreferences, travelPreferencesFromRow, applyPreferencePatch } from '../lib/travelPreferences';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';
export { normalizePreferences, PREFERENCE_OPTIONS } from '../lib/travelPreferences';

const STORAGE_KEY = 'ddubeok.preferences.v1';
const PreferencesContext = createContext(null);

function readGuest() {
  try {
    return { preferences: normalizePreferences(JSON.parse(window.localStorage.getItem(STORAGE_KEY))), conditions: readCourseConditions() };
  } catch {
    return { preferences: { ...DEFAULT_PREFERENCES }, conditions: null };
  }
}

function ScopedPreferences({ children, userId, authLoading }) {
  const { refreshProfile } = useAuth();
  const [settings, setSettings] = useState(() => userId ? { preferences: { ...DEFAULT_PREFERENCES }, conditions: null } : readGuest());
  const [status, setStatus] = useState(userId ? 'loading' : 'ready');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  useEffect(() => {
    if (!userId || authLoading) return undefined;
    let cancelled = false;
    setStatus('loading');
    setError('');
    (async () => {
      try {
        if (!supabase) throw new Error('Service unavailable');
        const { data, error: loadError } = await supabase.from('user_travel_preferences').select('*').eq('user_id', userId).maybeSingle();
        if (loadError) throw loadError;
        if (cancelled) return;
        // No automatic migration: guest choices are saved only after the user confirms.
        setSettings(travelPreferencesFromRow(data) ?? readGuest());
        setStatus('ready');
      } catch {
        if (!cancelled) {
          reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_PREFERENCES_FAILED);
          setError('여행 스타일을 불러오지 못했습니다. 다시 시도해 주세요.');
          setStatus('error');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [userId, authLoading, attempt]);

  // Route controls apply immediately in this session. Account persistence is explicit in the style form.
  const updatePreferences = useCallback((patch) => {
    setSettings((current) => {
      const next = applyPreferencePatch(current, patch);
      if (!userId) {
        try { saveGuestTravelSettings(window.localStorage, next); } catch { /* Session settings remain usable. */ }
      }
      return next;
    });
  }, [userId]);

  const saveTravelStyle = useCallback(async (form) => {
    if (authLoading || status !== 'ready') throw new Error('설정을 불러온 뒤 다시 저장해 주세요.');
    if (savingRef.current) throw new Error('저장 중입니다. 잠시 기다려 주세요.');
    const next = prepareTravelPreferences(form, settings.preferences);
    savingRef.current = true;
    setSaving(true);
    try {
      if (userId) {
        if (!supabase) throw new Error('계정에 저장할 수 없습니다. 잠시 후 다시 시도해 주세요.');
        const { error: saveError } = await supabase.rpc('save_my_travel_preferences', { ...next.args, p_expected_user_id: userId });
        if (saveError) {
          reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_PREFERENCES_FAILED);
          throw new Error('계정에 저장하지 못했습니다. 입력값을 유지했으니 다시 시도해 주세요.', { cause: saveError });
        }
      } else {
        try {
          saveGuestTravelSettings(window.localStorage, next);
        } catch (cause) {
          throw new Error('이 기기에 저장하지 못했습니다. 브라우저의 저장 공간 설정을 확인해 주세요.', { cause });
        }
      }
      if (!active.current) throw new Error('계정이 변경되었습니다. 현재 계정에서 다시 확인해 주세요.');
      setSettings({ preferences: next.preferences, conditions: next.conditions });
      if (userId) await refreshProfile().catch(() => null);
    } finally {
      savingRef.current = false;
      if (active.current) setSaving(false);
    }
  }, [authLoading, status, settings.preferences, userId, refreshProfile]);

  const value = useMemo(() => ({
    preferences: settings.preferences, courseConditions: settings.conditions,
    updatePreferences, saveTravelStyle, saving,
    status: authLoading ? 'loading' : status, error,
    retry: () => setAttempt((value) => value + 1),
    storage: userId ? 'account' : 'device',
  }), [settings, updatePreferences, saveTravelStyle, saving, authLoading, status, error, userId]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function PreferencesProvider({ children }) {
  const { user, loading } = useAuth();
  // Discard the previous account's settings and in-flight form state.
  return <ScopedPreferences key={user?.id ?? 'guest'} userId={user?.id ?? null} authLoading={loading}>{children}</ScopedPreferences>;
}

export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('usePreferences는 PreferencesProvider 안에서만 사용할 수 있습니다.');
  return value;
}
