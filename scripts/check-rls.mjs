import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';

const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split(/\r?\n/)
    .filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);

const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const results = [];
const check = (name, expect, ok, detail) =>
  results.push({ 검사: name, 기대: expect, 결과: ok ? 'PASS' : 'FAIL', 상세: detail });

// 1. 공개 데이터 조회 가능해야 함
{
  const { data, error } = await sb.from('spot_regions').select('name').order('sort_order');
  check('anon → spot_regions 조회', '3건 반환',
    !error && data?.length === 3, error?.message ?? `${data?.length}건: ${data?.map(r => r.name).join(', ')}`);
}

// 2. 공개 데이터에 쓰기는 막혀야 함 (정책 없음)
{
  const { error } = await sb.from('spot_regions').insert({ name: '해킹권역', sort_order: 99 });
  check('anon → spot_regions 삽입', '차단', !!error, error?.message ?? '⚠️ 삽입 성공해버림');
}

// 3. XP 원장은 anon이 못 봐야 함 (정책이 authenticated 전용)
{
  const { data, error } = await sb.from('user_xp_history').select('*');
  check('anon → user_xp_history 조회', '0건 또는 거부',
    !!error || data?.length === 0, error?.message ?? `${data?.length}건`);
}

// 4. 비공개 코스는 안 보여야 함
{
  const { data, error } = await sb.from('courses').select('status, visibility');
  check('anon → courses 조회', '공개 또는 링크 공개된 게시 코스만 반환',
    !error && data?.every(row => row.status === 'published' && ['public', 'unlisted'].includes(row.visibility)), error?.message ?? `${data?.length}건`);
}

// 5. profiles에 임의 삽입 시도 → 막혀야 함 (INSERT 정책 없음)
{
  const { error } = await sb.from('profiles')
    .insert({ id: '00000000-0000-0000-0000-000000000001', nickname: '침입자' });
  check('anon → profiles 삽입', '차단', !!error, error?.message ?? '⚠️ 삽입 성공해버림');
}

// 6. reports의 운영자 전용 컬럼 → 조회 자체가 거부돼야 함
{
  const { error } = await sb.from('reports').select('admin_note');
  check('anon → reports.admin_note 조회', '컬럼 권한 거부', !!error, error?.message ?? '⚠️ 조회 성공해버림');
}

console.table(results);
const failed = results.filter(r => r.결과 === 'FAIL');
console.log(failed.length ? `\n❌ 실패 ${failed.length}건` : '\n✅ 전부 통과');
process.exit(failed.length ? 1 : 0);
