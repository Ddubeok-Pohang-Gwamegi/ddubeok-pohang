# 뚜벅포항 DB(Supabase) 세팅 안내

팀원이 처음 합류할 때, 그리고 스키마를 바꿀 때 보는 문서.

## 프로젝트 정보

| 항목 | 값 |
| --- | --- |
| Organization | `뚜벅포항` |
| Project | `Ddubeok_Pohang` |
| Project ref | `ilkslxdtiaadcxqtfwdp` |
| Region | Northeast Asia (Seoul) |
| Postgres | 17 |

---

## 1. 팀원 로컬 세팅

```bash
git clone https://github.com/Ddubeok-Pohang-Gwamegi/Ddubeok_Pohang_prototype.git
cd Ddubeok_Pohang_prototype
npm install
cp .env.example .env
```

`.env`에 아래 두 값을 채운다. 팀 채팅에서 받는다.

```
VITE_SUPABASE_URL=https://ilkslxdtiaadcxqtfwdp.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

연결 확인:

```bash
npm run check:rls   # 전부 PASS면 정상
npm run dev
```

> `anon key`는 프론트엔드 번들에 그대로 실리는 **공개 키**다. 노출을 걱정할 필요 없다.
> 실제 방어선은 RLS 정책이다.

---

## 2. 절대 하면 안 되는 것

### 대시보드 Table Editor에서 스키마를 직접 바꾸지 말 것

팀 DB에서 사고가 나는 1순위 경로다. 한 명이 대시보드에서 컬럼을 바꾸면
다른 사람 코드가 조용히 깨지고, 무엇이 언제 바뀌었는지 추적할 방법이 없다.

스키마 변경은 **반드시** `supabase/migrations/`에 파일을 추가하고 PR로 올린다.
(아래 4번 참고)

### `service_role` 키를 커밋하거나 공유하지 말 것

`service_role` 키는 **RLS를 통째로 우회한다.** 이 키가 유출되면 모든 사용자
데이터를 읽고 쓸 수 있다.

- `.env`에 넣지 않는다
- 팀 채팅에 붙여넣지 않는다
- 서버 환경변수(Vercel 프로젝트 설정)로만 주입한다

---

## 3. 알아둘 제약

### 클라이언트에서 쓸 수 없는 테이블

경험치 조작을 막기 위해 아래는 **조회만** 가능하다. 프론트엔드에서
`insert`/`update` 하면 실패한다.

| 테이블 | 이유 |
| --- | --- |
| `user_spot_visits` | 방문 기록을 마음대로 넣으면 XP 조작 가능 |
| `user_course_completions` | 완료 기록 위조 방지 |
| `user_xp_history` | XP 원장 |
| `profiles.experience_point` / `level` / `status` | 트리거로 보호 |
| `exploration_sessions` / `exploration_location_samples` | 위치 인증 증거 위조 방지 |
| `spot_visit_candidates` | 서버가 계산한 인증 후보 |

→ 스팟 발견은 클라이언트의 직접 테이블 쓰기 대신 인증된
   `start_exploration_session`, `append_exploration_samples`,
   `confirm_spot_visits`, `stop_exploration_session` RPC만 사용한다.
   RPC가 서버에서 위치 증거를 다시 검증하고 방문·XP·레벨을 한 트랜잭션으로 처리한다.

### 스팟 발견 카탈로그와 임시 위치정보

- 프런트 스팟 ID는 `spots.client_spot_id`로 DB UUID와 연결한다.
- `npm run generate:spot-discovery-catalog`는 현재 344개 카탈로그 마이그레이션을 다시 생성한다.
- 원시 위치 샘플은 방문 인증 증거로만 사용하고, 인증 완료 또는 최대 24시간 뒤 삭제한다.
- 운영 환경에서는 `cleanup_expired_exploration_data()`를 service role 일정 작업으로 실행한다.
- 상세 설계와 검증 명령은 `doc/spot-discovery-xp-plan.md`를 따른다.

### 길찾기 택시 설정값

`user_travel_preferences.taxi_preference`의 기존 값은 유지한다. `blocked`는
택시를 전혀 이용하지 않는 선택을 저장하기 위해 추가한 값이다.

| DB 값 | 화면 문구 | 동작 |
| --- | --- | --- |
| `avoid` | 기존 설정 | 기존 동작 유지 |
| `allow` | 기존 설정 | 기존 동작 유지 |
| `prefer` | 기존 설정 | 기존 동작 유지 |
| `blocked` | 택시 안 타기 | 택시 후보를 만들지 않는다. |

`20260907090000_taxi_preference_modes.sql`은 기존 데이터 값을 변환하지 않는다.

### 운영자 콘솔도 서버 경로로

`reports.admin_note`, `assigned_admin_id`는 클라이언트에서 읽을 수 없다.
moderator/admin도 PostgREST에서는 결국 `authenticated` 역할이라,
컬럼 권한만으로는 운영자와 일반 사용자를 구분할 수 없기 때문이다.
신고 처리 화면은 서버를 거쳐야 한다.

### Free 플랜 자동 중지

**1주일간 요청이 없으면 프로젝트가 자동 pause된다.**
공모전 심사 기간에 멈추면 치명적이므로, 제출 전후로는 주기적 접속이 필요하다.

---

## 4. 스키마 바꾸는 방법

```bash
# 1. 새 마이그레이션 파일 생성
npx supabase migration new 무엇을_바꾸는지

# 2. 생성된 supabase/migrations/<타임스탬프>_무엇을_바꾸는지.sql 에 SQL 작성

# 3. 로컬에서 검증 (Docker Desktop 필요)
npm run db:reset     # 전체 마이그레이션 + seed 재실행

# 4. PR 올리기
```

원격 반영은 리뷰 후 `npm run db:push`.

> 로컬 `supabase/migrations/`의 파일명(타임스탬프)은 원격 DB의 마이그레이션
> 버전과 일치해야 한다. 어긋나면 `db push`가 이미 적용된 것을 다시 실행하려
> 시도하면서 깨진다.

### 타입 생성

스키마를 바꾼 뒤:

```bash
npm run db:types     # src/lib/database.types.ts 갱신
```

---

## 5. Auth (SNS 로그인)

로그인은 **SNS 연동만** 사용한다. 이메일/비밀번호 가입은 쓰지 않는다.

> 공모전 제출 시 "SNS 연동 로그인" 항목에 해당하므로 **별도 테스트 계정을
> 만들 필요가 없다.**

### 대시보드 설정 (프로젝트 소유자가 1회 수행)

**Authentication → URL Configuration**

- Site URL: Vercel 배포 주소
- Redirect URLs: 배포 주소와 함께 아래를 반드시 추가
  ```
  http://localhost:5173/**
  ```
  이게 없으면 팀원들이 로컬에서 로그인 테스트를 못 한다.

**Authentication → Providers**

각 제공자 콘솔에서 OAuth 앱을 만들고, 콜백 URL로 아래를 등록한다.

```
https://ilkslxdtiaadcxqtfwdp.supabase.co/auth/v1/callback
```

그렇게 얻은 Client ID / Secret을 Supabase Providers 화면에 입력한다.

| 제공자 | 앱 등록처 |
| --- | --- |
| Google | Google Cloud Console → APIs & Services → Credentials |
| Kakao | Kakao Developers → 내 애플리케이션 → 카카오 로그인 |

### 가입 시 동작

`auth.users`에 행이 생기면 트리거(`handle_new_user`)가 `profiles`를 자동 생성한다.

- 닉네임은 SNS 프로필의 `nickname` → `full_name` 순으로 가져오고,
  둘 다 없으면 `뚜벅이xxxxxx` 형태로 생성한다
- 닉네임 중복은 허용한다. 사용자 구분은 `profiles.id`(UUID)로 한다

---

## 6. 참고

- 2026-09-18 P0·P1 반영: [release-readiness.md](./release-readiness.md)
- 닉네임·선호 저장은 `20260918002000_profile_and_preferences.sql`의 RPC를 사용한다.
  선호 저장 성공과 온보딩 완료를 원자적으로 처리하며, 클라이언트의 직접 완료 플래그 갱신은 허용하지 않는다.
- 신규 설정 검증 SQL: `supabase/tests/profile_and_preferences.sql` (운영 연결 가능한 환경에서 실행, 시험 데이터 롤백).

- 스키마 설계 배경: `../뚜벅포항 Supabase 데이터 스키마 기획안.md`
- RLS 동작 확인: `npm run check:rls` (`scripts/check-rls.mjs`)
- 외부 API 연결·배포: [API_SETUP.md](./API_SETUP.md)
