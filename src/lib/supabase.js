import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

// 앱 전체가 AuthProvider를 통해 이 모듈을 불러오므로, 환경변수가 없을 때 throw하면
// 로그인과 무관한 화면(지도·경로)까지 전부 흰 화면이 된다. 경고만 남기고 null을 내보낸다.
if (!url || !anonKey) {
  console.warn(
    'Supabase 환경변수가 설정되지 않았습니다. .env.example 을 참고해 VITE_SUPABASE_URL 과 VITE_SUPABASE_ANON_KEY 를 채워주세요.',
  );
}

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  })
  : null;
