import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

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
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return undefined;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;

  useEffect(() => {
    if (!supabase || !userId) {
      setProfile(null);
      return undefined;
    }

    let cancelled = false;
    // onAuthStateChange 콜백 안에서 supabase 호출을 await하면 교착될 수 있어 별도 effect로 분리한다.
    supabase
      .from('profiles')
      .select('id, nickname, level, experience_point')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) console.warn('[auth] 프로필 조회 실패:', error.message);
        setProfile(data ?? null);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      throw new Error('Supabase 환경변수가 설정되지 않아 로그인할 수 없습니다.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/profile`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const value = useMemo(() => {
    const user = session?.user ?? null;
    const meta = user?.user_metadata ?? {};
    return {
      loading,
      user,
      profile,
      isLoggedIn: Boolean(user),
      displayName: profile?.nickname || meta.full_name || meta.name || '뚜벅이',
      avatarUrl: meta.avatar_url || meta.picture || null,
      email: user?.email ?? '',
      signInWithGoogle,
      signOut,
    };
  }, [session, profile, loading, signInWithGoogle, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth는 AuthProvider 안에서만 사용할 수 있습니다.');
  }
  return context;
}
