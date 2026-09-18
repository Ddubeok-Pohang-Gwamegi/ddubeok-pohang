import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { validateNickname } from '../lib/travelPreferences';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';

const AuthContext = createContext(null);

/**
 * 로그인 세션(Supabase Auth)과 profiles 행의 단일 소스.
 *
 * profiles 행은 가입 시 handle_new_user 트리거가 만든다. 트리거 직후에는
 * 조회가 비어 있을 수 있어, 없으면 null로 두고 화면은 SNS 메타데이터로 대체한다.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState('idle');
  const [loading, setLoading] = useState(Boolean(supabase));
  const profileRequestRef = useRef(0);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    let receivedAuthEvent = false;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      receivedAuthEvent = true;
      setSession(nextSession);
      setLoading(false);
    });
    supabase.auth.getSession().then(({ data: initial }) => {
      if (!active || receivedAuthEvent) return;
      setSession(initial.session);
      setLoading(false);
    }).catch(() => {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_AUTH_FAILED);
      if (active && !receivedAuthEvent) setLoading(false);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const userId = session?.user?.id;

  const refreshProfile = useCallback(async () => {
    const requestId = ++profileRequestRef.current;
    if (!supabase || !userId) {
      setProfile(null);
      setProfileStatus('idle');
      return null;
    }

    setProfileStatus('loading');
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, nickname, level, experience_point, onboarding_completed')
        .eq('id', userId)
        .maybeSingle();
      if (requestId !== profileRequestRef.current) return null;
      if (error) throw error;
      setProfile(data ?? null);
      setProfileStatus(data ? 'ready' : 'error');
      return data ?? null;
    } catch (error) {
      if (requestId === profileRequestRef.current) {
        reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_PROFILE_FAILED);
        console.warn('[auth] 프로필 조회 실패:', error.message);
        setProfileStatus('error');
      }
      return null;
    }
  }, [userId]);

  useEffect(() => {
    if (!supabase || !userId) {
      profileRequestRef.current += 1;
      setProfile(null);
      return undefined;
    }
    // onAuthStateChange 콜백 안에서 Supabase 호출을 기다리지 않고 별도 effect에서 갱신한다.
    refreshProfile();
    return () => { profileRequestRef.current += 1; };
  }, [refreshProfile, userId]);

  const saveNickname = useCallback(async (value) => {
    if (!supabase || !userId) throw new Error('로그인 후 닉네임을 변경해 주세요.');
    const nickname = validateNickname(value);
    const version = ++profileRequestRef.current;
    const { data, error } = await supabase.rpc('set_my_nickname', { p_expected_user_id: userId, p_nickname: nickname });
    if (error) {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_PROFILE_FAILED);
      throw new Error('닉네임을 저장하지 못했습니다. 다시 시도해 주세요.', { cause: error });
    }
    if (version !== profileRequestRef.current || data?.id !== userId) {
      throw new Error('계정 정보가 변경되었습니다. 새로고침 후 저장 결과를 확인해 주세요.');
    }
    setProfile(data);
    setProfileStatus('ready');
  }, [userId]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      throw new Error('현재 로그인을 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/profile`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_AUTH_FAILED);
      throw error;
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_AUTH_FAILED);
      throw error;
    }
  }, []);

  const value = useMemo(() => {
    const user = session?.user ?? null;
    const meta = user?.user_metadata ?? {};
    const ownProfile = profile?.id === user?.id ? profile : null;
    return {
      loading,
      user,
      profile: ownProfile,
      profileStatus,
      saveNickname,
      isLoggedIn: Boolean(user),
      displayName: ownProfile?.nickname || meta.full_name || meta.name || '뚜벅이',
      avatarUrl: meta.avatar_url || meta.picture || null,
      email: user?.email ?? '',
      signInWithGoogle,
      signOut,
      refreshProfile,
    };
  }, [session, profile, profileStatus, saveNickname, loading, signInWithGoogle, signOut, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth는 AuthProvider 안에서만 사용할 수 있습니다.');
  }
  return context;
}
