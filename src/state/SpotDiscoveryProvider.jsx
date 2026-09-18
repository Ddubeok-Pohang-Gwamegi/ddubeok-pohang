import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';
import { SpotDiscoveryContext } from './spotDiscoveryContext';
import { createBrowserLocationTracker } from '../features/spotDiscovery/adapters/browser-location-tracker.js';
import { createBoundedSampleBuffer } from '../features/spotDiscovery/domain/bounded-sample-buffer.js';
import { createSpotDiscoveryEngine } from '../features/spotDiscovery/domain/discovery-engine.js';
import { recommendedVisitRadiusM } from '../features/spotDiscovery/domain/catalog-audit.js';
import { createSpotSpatialIndex } from '../features/spotDiscovery/domain/spot-spatial-index.js';
import { XP_PER_FIRST_SPOT } from '../features/spotDiscovery/domain/level-policy.js';

const ACTIVE_STATUSES = new Set(['starting', 'tracking', 'waiting']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function discoveryError(error) {
  const message = String(error?.message || error || '알 수 없는 오류');
  if (message.includes('AUTHENTICATION_REQUIRED')) return '로그인 후 스팟 발견을 시작해 주세요.';
  if (message.includes('INVALID_SESSION')) return '탐험 세션이 만료됐어요. 다시 시작해 주세요.';
  if (message.includes('Could not find the function')) return '스팟 발견 서버 기능이 아직 배포되지 않았어요.';
  return message;
}

function prepareSpots(spots) {
  return (spots ?? [])
    .filter((spot) => spot?.id && Number.isFinite(spot.lat) && Number.isFinite(spot.lng))
    .map((spot) => ({
      ...spot,
      visitEligible: true,
      visitRadiusM: recommendedVisitRadiusM(spot),
      isActive: true,
    }));
}

function pendingCandidate(candidate) {
  return !candidate.status || candidate.status === 'PENDING';
}

export function SpotDiscoveryProvider({ children }) {
  const { user, profile, refreshProfile } = useAuth();
  const [status, setStatus] = useState('idle');
  const [position, setPosition] = useState(null);
  const [error, setError] = useState('');
  const [candidateMap, setCandidateMap] = useState({});
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [spotMap, setSpotMap] = useState(new Map());
  const [summary, setSummary] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [lastConfirmation, setLastConfirmation] = useState(null);

  const statusRef = useRef(status);
  const sessionIdRef = useRef(null);
  const trackerRef = useRef(null);
  const engineRef = useRef(null);
  const bufferRef = useRef(createBoundedSampleBuffer({ capacity: 500 }));
  const flushTimerRef = useRef(null);
  const flushInFlightRef = useRef(false);
  const retryRequestIdRef = useRef(null);
  const onlineRef = useRef(typeof navigator === 'undefined' ? true : navigator.onLine);

  const updateStatus = useCallback((nextStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  }, []);

  const refreshSummary = useCallback(async () => {
    if (!supabase || !user) {
      setSummary(null);
      return null;
    }
    const { data, error: summaryError } = await supabase.rpc('get_exploration_summary');
    if (summaryError) {
      setError(discoveryError(summaryError));
      return null;
    }
    setSummary(data);
    return data;
  }, [user]);

  const mergeCandidates = useCallback((candidates, { serverVerified = false } = {}) => {
    if (!candidates?.length) return;
    const pendingIds = [];
    setCandidateMap((current) => {
      const next = { ...current };
      for (const rawCandidate of candidates) {
        const spotId = String(rawCandidate.spotId);
        const existing = next[spotId];
        const candidate = {
          ...existing,
          ...rawCandidate,
          spotId,
          status: rawCandidate.status || existing?.status || 'PENDING',
          serverVerified: serverVerified || existing?.serverVerified || false,
        };
        next[spotId] = candidate;
        if (pendingCandidate(candidate)) pendingIds.push(spotId);
      }
      return next;
    });
    setSelectedIds((current) => {
      const next = new Set(current);
      pendingIds.forEach((spotId) => next.add(spotId));
      return next;
    });
  }, []);

  const flushBufferedSamples = useCallback(async () => {
    if (
      !supabase
      || !user
      || !sessionIdRef.current
      || !onlineRef.current
      || flushInFlightRef.current
    ) return false;

    const snapshot = bufferRef.current.snapshot();
    if (snapshot.samples.length === 0) return true;
    const batch = bufferRef.current.take(Math.min(50, snapshot.samples.length));
    const batchRequestId = retryRequestIdRef.current || requestId();
    flushInFlightRef.current = true;
    setIsSyncing(true);

    const { data, error: appendError } = await supabase.rpc('append_exploration_samples', {
      p_session_id: sessionIdRef.current,
      p_samples: batch,
      p_request_id: batchRequestId,
    });

    flushInFlightRef.current = false;
    setIsSyncing(false);
    if (appendError) {
      bufferRef.current.restoreFront(batch);
      retryRequestIdRef.current = batchRequestId;
      setError(`위치 기록을 서버에 전송하지 못했어요. 연결되면 다시 시도합니다. (${discoveryError(appendError)})`);
      return false;
    }

    retryRequestIdRef.current = null;
    setError('');
    mergeCandidates(data?.candidates ?? [], { serverVerified: true });
    if (bufferRef.current.snapshot().samples.length > 0 && flushTimerRef.current === null) {
      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null;
        flushBufferedSamples();
      }, 250);
    }
    return true;
  }, [mergeCandidates, user]);

  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current !== null) return;
    flushTimerRef.current = window.setTimeout(() => {
      flushTimerRef.current = null;
      flushBufferedSamples();
    }, 2_000);
  }, [flushBufferedSamples]);

  const receiveSample = useCallback((sample) => {
    setPosition({
      lat: sample.latitude,
      lng: sample.longitude,
      accuracy: sample.accuracyM,
      updatedAt: sample.observedAtMs,
    });
    updateStatus('tracking');
    setError('');

    const detection = engineRef.current?.ingestSample(sample);
    if (detection?.accepted) mergeCandidates(detection.addedCandidates);
    bufferRef.current.enqueue(sample);
    if (onlineRef.current) scheduleFlush();
  }, [mergeCandidates, scheduleFlush, updateStatus]);

  const stop = useCallback(async ({ silent = false } = {}) => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    trackerRef.current?.stop();
    trackerRef.current = null;

    const currentSessionId = sessionIdRef.current;
    if (!currentSessionId) {
      updateStatus('idle');
      setPosition(null);
      return;
    }

    await flushBufferedSamples();
    if (supabase && user) {
      const { error: stopError } = await supabase.rpc('stop_exploration_session', {
        p_session_id: currentSessionId,
        p_request_id: requestId(),
      });
      if (stopError && !silent) setError(discoveryError(stopError));
    }
    updateStatus('stopped');
    setPosition(null);
  }, [flushBufferedSamples, updateStatus, user]);

  const start = useCallback(async ({ spots, courseId = null } = {}) => {
    if (ACTIVE_STATUSES.has(statusRef.current)) return;
    if (!user) {
      setError('로그인 후 스팟 발견을 시작해 주세요.');
      return;
    }
    if (!supabase) {
      setError('서버 연결 설정을 확인해 주세요.');
      return;
    }

    const preparedSpots = prepareSpots(spots);
    if (preparedSpots.length === 0) {
      setError('스팟 정보를 불러온 뒤 다시 시도해 주세요.');
      return;
    }

    updateStatus('starting');
    setError('');
    setCandidateMap({});
    setSelectedIds(new Set());
    setLastConfirmation(null);
    bufferRef.current.clear();
    retryRequestIdRef.current = null;

    const latestSummary = await refreshSummary();
    const { data, error: startError } = await supabase.rpc('start_exploration_session', {
      p_request_id: requestId(),
      p_course_id: typeof courseId === 'string' && UUID_PATTERN.test(courseId) ? courseId : null,
    });
    if (startError) {
      updateStatus('error');
      setError(discoveryError(startError));
      return;
    }

    sessionIdRef.current = data.sessionId;
    const indexedSpots = prepareSpots(preparedSpots);
    engineRef.current = createSpotDiscoveryEngine({
      spots: indexedSpots,
      visitedSpotIds: latestSummary?.visitedSpotIds ?? [],
      policy: data.samplePolicy ?? {},
      spatialIndex: createSpotSpatialIndex(indexedSpots),
    });
    setSpotMap(new Map(preparedSpots.map((spot) => [String(spot.id), spot])));

    const tracker = createBrowserLocationTracker({
      onSample: receiveSample,
      trackingPolicy: data.samplePolicy ?? {},
      onError: (locationError) => {
        const denied = locationError?.code === 1;
        updateStatus(denied ? 'error' : 'waiting');
        setError(denied
          ? '위치 권한이 거부됐어요. 브라우저 설정에서 허용한 뒤 다시 시작해 주세요.'
          : '위치 신호를 기다리고 있어요. GPS와 네트워크를 확인해 주세요.');
        if (denied) trackerRef.current?.stop();
      },
    });

    try {
      tracker.start();
      trackerRef.current = tracker;
      updateStatus('waiting');
    } catch (trackerError) {
      updateStatus('error');
      setError(trackerError.message === 'LOCATION_REQUIRES_SECURE_CONTEXT'
        ? '위치 확인은 HTTPS 또는 localhost에서만 이용할 수 있어요.'
        : '이 브라우저에서는 위치 확인을 사용할 수 없어요.');
      await supabase.rpc('stop_exploration_session', {
        p_session_id: data.sessionId,
        p_request_id: requestId(),
      });
    }
  }, [receiveSample, refreshSummary, updateStatus, user]);

  const confirmSelected = useCallback(async () => {
    if (!sessionIdRef.current || selectedIds.size === 0 || !supabase || !user) return null;
    setIsConfirming(true);
    setError('');
    try {
      await flushBufferedSamples();
      const { data: serverCandidates, error: candidateError } = await supabase.rpc(
        'get_exploration_candidates',
        { p_session_id: sessionIdRef.current },
      );
      if (candidateError) throw candidateError;
      mergeCandidates(serverCandidates ?? [], { serverVerified: true });
      const verifiedIds = new Set(
        (serverCandidates ?? []).filter(pendingCandidate).map((candidate) => String(candidate.spotId)),
      );
      const selectedVerifiedIds = [...selectedIds].filter((spotId) => verifiedIds.has(spotId));
      if (selectedVerifiedIds.length === 0) {
        throw new Error('서버에서 확인된 인증 후보가 아직 없어요. 잠시 후 다시 시도해 주세요.');
      }

      const { data, error: confirmationError } = await supabase.rpc('confirm_spot_visits', {
        p_session_id: sessionIdRef.current,
        p_selected_spot_ids: selectedVerifiedIds,
        p_request_id: requestId(),
      });
      if (confirmationError) throw confirmationError;

      const completedIds = new Set(data.results.map((result) => String(result.spotId)));
      setCandidateMap((current) => {
        const next = { ...current };
        for (const result of data.results) {
          const spotId = String(result.spotId);
          if (next[spotId]) next[spotId] = { ...next[spotId], status: result.status };
        }
        return next;
      });
      setSelectedIds((current) => new Set([...current].filter((spotId) => !completedIds.has(spotId))));
      engineRef.current?.markVisited(
        data.results
          .filter((result) => ['AWARDED', 'ALREADY_VISITED'].includes(result.status))
          .map((result) => result.spotId),
      );
      setLastConfirmation({
        ...data,
        results: data.results.map((result) => ({
          ...result,
          spotName: spotMap.get(String(result.spotId))?.name ?? result.spotId,
        })),
      });
      await Promise.all([refreshSummary(), refreshProfile()]);
      return data;
    } catch (confirmationError) {
      setError(discoveryError(confirmationError));
      return null;
    } finally {
      setIsConfirming(false);
    }
  }, [flushBufferedSamples, mergeCandidates, refreshProfile, refreshSummary, selectedIds, spotMap, user]);

  const toggleCandidate = useCallback((spotId) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(spotId)) next.delete(spotId);
      else next.add(spotId);
      return next;
    });
  }, []);

  const selectAllCandidates = useCallback((selectAll) => {
    setSelectedIds(selectAll
      ? new Set(Object.values(candidateMap).filter(pendingCandidate).map((candidate) => candidate.spotId))
      : new Set());
  }, [candidateMap]);

  useEffect(() => {
    const handleOnline = () => {
      onlineRef.current = true;
      flushBufferedSamples();
    };
    const handleOffline = () => { onlineRef.current = false; };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushBufferedSamples]);

  useEffect(() => {
    if (user) refreshSummary();
    else {
      trackerRef.current?.stop();
      trackerRef.current = null;
      sessionIdRef.current = null;
      engineRef.current = null;
      bufferRef.current.clear();
      setCandidateMap({});
      setSelectedIds(new Set());
      setSummary(null);
      setPosition(null);
      updateStatus('idle');
    }
  }, [refreshSummary, updateStatus, user]);

  useEffect(() => () => {
    trackerRef.current?.stop();
    if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
  }, []);

  const candidates = useMemo(() => Object.values(candidateMap)
    .filter(pendingCandidate)
    .map((candidate) => ({ ...candidate, spot: spotMap.get(candidate.spotId) ?? null }))
    .sort((left, right) => left.nearestDistanceM - right.nearestDistanceM), [candidateMap, spotMap]);

  const value = useMemo(() => ({
    status,
    isActive: ACTIVE_STATUSES.has(status),
    position,
    error,
    candidates,
    selectedIds,
    selectedCount: selectedIds.size,
    expectedXp: selectedIds.size * XP_PER_FIRST_SPOT,
    summary: summary ?? (profile ? {
      totalXp: profile.experience_point,
      level: profile.level,
      uniqueVisitedSpotCount: 0,
      totalEligibleSpotCount: 344,
      visitedSpotIds: [],
    } : null),
    isSyncing,
    isConfirming,
    lastConfirmation,
    start,
    stop,
    toggleCandidate,
    selectAllCandidates,
    confirmSelected,
    refreshSummary,
  }), [
    candidates,
    confirmSelected,
    error,
    isConfirming,
    isSyncing,
    lastConfirmation,
    position,
    profile,
    refreshSummary,
    selectAllCandidates,
    selectedIds,
    start,
    status,
    stop,
    summary,
    toggleCandidate,
  ]);

  return <SpotDiscoveryContext.Provider value={value}>{children}</SpotDiscoveryContext.Provider>;
}
