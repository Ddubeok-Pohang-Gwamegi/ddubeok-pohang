import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'ddubeok.preferences.v1';

const WALKING_PREFERENCES = ['high', 'moderate', 'low'];
const BUDGETS = ['free', 'low', 'any'];
const WALK_SPEEDS = ['slow', 'normal', 'fast'];
const TAXI_MODES = ['blocked', 'discouraged', 'allowed'];

const DEFAULT_PREFERENCES = {
  walkingPreference: 'moderate',
  budget: 'low',
  taxiMode: 'discouraged',
  walkSpeed: 'normal',
};

/**
 * 오래되었거나 손상된 localStorage blob이 앱을 죽이면 안 된다.
 * 필드마다 허용된 enum으로 clamp하고, 모르는 값은 기본값으로 되돌린다.
 */
export function normalizePreferences(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFERENCES };
  return {
    walkingPreference: WALKING_PREFERENCES.includes(raw.walkingPreference)
      ? raw.walkingPreference
      : DEFAULT_PREFERENCES.walkingPreference,
    budget: BUDGETS.includes(raw.budget) ? raw.budget : DEFAULT_PREFERENCES.budget,
    taxiMode: TAXI_MODES.includes(raw.taxiMode)
      ? raw.taxiMode
      : raw.taxiAllowed === true
        ? 'allowed'
        : 'discouraged',
    walkSpeed: WALK_SPEEDS.includes(raw.walkSpeed) ? raw.walkSpeed : DEFAULT_PREFERENCES.walkSpeed,
  };
}

function readStoredPreferences() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return normalizePreferences(JSON.parse(raw));
  } catch {
    // Safari 사생활 모드 등에서 접근 자체가 throw할 수 있다.
    return { ...DEFAULT_PREFERENCES };
  }
}

const PreferencesContext = createContext(null);

/**
 * 여행 선호도(걷기·예산·택시·걸음속도)의 단일 소스.
 *
 * localStorage와 React Context를 둘 다 쓴다 — 요구가 다르기 때문이다:
 *   - 새로고침 내구성(조건 답변·걸음속도) → localStorage
 *   - 라우트 간 반응성(설정 바꾸면 결과가 즉시 재정렬) → Context
 */
export function PreferencesProvider({ children }) {
  const [preferences, setPreferences] = useState(() => (
    typeof window === 'undefined' ? { ...DEFAULT_PREFERENCES } : readStoredPreferences()
  ));

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // 쓰기 실패(사생활 모드, 용량 초과 등)는 조용히 무시한다 — 세션 내 Context는 계속 동작한다.
    }
  }, [preferences]);

  const updatePreferences = useCallback((patch) => {
    setPreferences((current) => normalizePreferences({ ...current, ...patch }));
  }, []);

  const value = useMemo(() => ({ preferences, updatePreferences }), [preferences, updatePreferences]);

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error('usePreferences는 PreferencesProvider 안에서만 사용할 수 있습니다.');
  }
  return context;
}

export const PREFERENCE_OPTIONS = {
  WALKING_PREFERENCES,
  BUDGETS,
  WALK_SPEEDS,
  TAXI_MODES,
};
