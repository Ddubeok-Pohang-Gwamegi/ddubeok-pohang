import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'ddubeok.course-draft.v1';
const CourseDraftContext = createContext(null);

function readDraft() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((step) => step?.spot?.id) : [];
  } catch {
    return [];
  }
}

function writeDraft(steps) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(steps));
  } catch {
    // 저장 공간을 쓸 수 없어도 현재 화면의 작성 상태는 유지한다.
  }
}

function normalizeSteps(steps) {
  return steps.map((step, index) => ({
    ...step,
    spot: { ...step.spot, tags: Array.isArray(step.spot.tags) ? step.spot.tags : [] },
    spotId: step.spot.id,
    order: index + 1,
    duration: step.duration || '약 1시간',
    transit: index === 0
      ? null
      : step.transit || { type: 'walk', line: '도보 이동', duration: '15분', cost: '무료', stopName: '다음 장소 방향' },
  }));
}

/**
 * 저장 전 "작성 중 코스"의 단일 상태.
 * 비회원/회원 모두 기기 임시 보관만 하며, 최종 저장은 SavedCoursesProvider가 맡는다.
 */
export function CourseDraftProvider({ children }) {
  const [draftSteps, setDraftSteps] = useState(() => (
    typeof window === 'undefined' ? [] : normalizeSteps(readDraft())
  ));

  useEffect(() => {
    writeDraft(draftSteps);
  }, [draftSteps]);

  const addSpot = useCallback((spot) => {
    if (!spot?.id) return { added: false, reason: 'invalid' };
    if (draftSteps.some((step) => String(step.spot.id) === String(spot.id))) {
      return { added: false, reason: 'duplicate' };
    }
    // 상세 API의 선택 필드는 지도 타임라인에서 항상 배열로 다룬다.
    const draftSpot = { ...spot, tags: Array.isArray(spot.tags) ? spot.tags : [] };
    setDraftSteps(normalizeSteps([...draftSteps, { spot: draftSpot }]));
    return { added: true, reason: null };
  }, [draftSteps]);

  const removeSpot = useCallback((spotId) => {
    setDraftSteps((current) => normalizeSteps(
      current.filter((step) => String(step.spot.id) !== String(spotId)),
    ));
  }, []);

  const reorderSpots = useCallback((fromIndex, toIndex) => {
    setDraftSteps((current) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= current.length || toIndex >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return normalizeSteps(next);
    });
  }, []);

  const clearDraft = useCallback(() => setDraftSteps([]), []);

  const value = useMemo(() => ({ draftSteps, addSpot, removeSpot, reorderSpots, clearDraft }), [draftSteps, addSpot, removeSpot, reorderSpots, clearDraft]);
  return <CourseDraftContext.Provider value={value}>{children}</CourseDraftContext.Provider>;
}

export function useCourseDraft() {
  const context = useContext(CourseDraftContext);
  if (!context) throw new Error('useCourseDraft는 CourseDraftProvider 안에서만 사용할 수 있습니다.');
  return context;
}
