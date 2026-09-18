# 릴리스 운영 체크리스트

릴리스마다 이 문서를 복사해 배포 이슈나 PR에 붙이고, 실행자와 시각을 함께 기록한다. 자동 검사 통과는 운영 DB·OAuth·실기기 검증을 대신하지 않는다.

## 1. 배포 전 자동 검사

GitHub Actions의 `Release checks`가 PR과 `develop`/`main` push에서 아래 명령을 실행한다.
Vite 8의 Windows 네이티브 빌드 안정성을 위해 로컬·CI·배포 런타임은 `.nvmrc`와 `package.json`에 지정한 Node 22를 사용한다.

```bash
npm run check:release
```

- [ ] `Release checks` 성공
- [ ] 빌드 산출물의 초기 청크 크기 급증 없음
- [ ] 배포 환경변수 존재 확인(값을 이슈나 로그에 복사하지 않음)

## 2. Supabase 적용 기록

대시보드의 적용 이력과 `supabase/migrations/`를 대조한다. 비밀키나 접속 문자열은 기록하지 않는다.

| 마이그레이션 | 운영 적용 | 적용 시각(KST) | 실행자/근거 |
| --- | --- | --- | --- |
| `20260918000000_spot_discovery_xp.sql` | 미적용 | - | `supabase migration list` 조회(2026-09-18) |
| `20260918001000_spot_discovery_catalog.sql` | 미적용 | - | `supabase migration list` 조회(2026-09-18) |
| `20260918002000_profile_and_preferences.sql` | 미적용 | - | `supabase migration list` 조회(2026-09-18) |

- [ ] `supabase/tests/spot_discovery.sql` 통과
- [ ] `supabase/tests/profile_and_preferences.sql` 통과
- [ ] 연결된 프로젝트에서 `npm run db:types` 실행 후 생성 타입과 코드 대조
- [ ] `cleanup_expired_exploration_data()` 주기 실행과 24시간 내 삭제 확인

## 3. 배포 후 핵심 스모크 테스트

테스트 계정 A/B와 비회원 브라우저를 구분해 사용한다.

| 순서 | 확인 항목 | 결과/근거 |
| --- | --- | --- |
| 1 | 홈이 빈 화면 없이 열리고 관광지 목록이 보임 | |
| 2 | 관광지 상세를 열고 사진·출처·fallback 안내를 확인 | |
| 3 | 지도에서 스팟을 선택하고 정보창/바텀시트를 확인 | |
| 4 | 길찾기 성공 및 노선망 실패 시 오류·재시도(가짜 경로 없음) 확인 | |
| 5 | 비회원 코스 저장 후 로그인하여 계정으로 중복 없이 이전 | |
| 6 | 프로필에서 닉네임·여행 스타일 저장 후 새로고침 복원 | |
| 7 | 계정 A에서 B로 전환해 A의 설정·코스가 남지 않음을 확인 | |
| 8 | 공개 코스 게시·좋아요·삭제가 RLS 아래 정상 동작 | |
| 9 | 로그아웃 후 회원 데이터가 화면에 남지 않음을 확인 | |

모바일 Android/iOS에서는 지도 이동, 화면 회전, 뒤로가기, 화면 잠금·복귀, 위치 권한 거부·재허용도 별도로 확인한다.

## 4. 운영 오류 확인

Vercel Functions 로그에서 `type=operational_event` JSON을 릴리스별·`event`별로 집계한다. 클라이언트는 같은 탭에서 같은 이벤트를 1분에 한 번만 전송하므로 값은 정확한 요청 수가 아니라 영향을 받은 사용 흐름의 추세다.

허용 이벤트는 노선망, 관광지 live/fallback, Supabase 인증·프로필·설정·코스, 화면 렌더 실패로 제한된다. 이벤트 본문에는 사용자 ID, 위치 좌표, URL, 오류 메시지, 인증 토큰을 넣지 않는다.

- [ ] 배포 직후 새 오류 이벤트 급증 없음
- [ ] 오류가 있으면 해당 시각의 서버 API 로그와 대조
- [ ] 조사 자료에 원문 토큰·좌표·개인정보를 복사하지 않음
