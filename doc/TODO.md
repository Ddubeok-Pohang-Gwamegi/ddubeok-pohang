# 뚜벅포항 길찾기 — 구현 TODO

> 이 목록은 과거 구현 단계의 기록입니다. 선호 연동·경관 특징 등 후속 구현을 모두 반영하지 않습니다. 현재 우선순위와 검증 결과는 [2026-09-19 점검 결과](./release-status-2026-09-19.md)를 확인하세요.

> 기준 문서: `history.md`, `plan.md`, 아키텍처 아티팩트 https://claude.ai/code/artifact/7b431db2-d666-4b04-af8f-a7fd6e5a6c76
> 현재 상태(2026-08-13 갱신): 실노선 그래프 + Phase 3 UI + Phase 4 실시간 도착·차량 위치 연동 완료, 91개 테스트 통과. 세부 구현은 [realtime-bus.md](./realtime-bus.md) 참고.

---

## 외부 API·운영 확인

TAGO 버스 API와 노선 그래프 생성에 필요한 공공데이터포털 키는 현재 사용 가능하다. 아래에는 운영 전 추가 확인이 필요한 항목만 남긴다.

- [x] **TAGO 버스 API 호출 확인** — 별도 `TAGO_API_KEY`가 없을 때 `KTO_TOUR_API_KEY`를 사용하는 폴백으로 포항 도착·위치 API 정상 응답 확인
- [ ] **운영계정 상향 신청** — 개발계정 1,000회/일로는 전체 크롤(1,000~1,500회)에 1~2일 걸림. 승인 대기가 있으니 키 발급과 동시에 신청.
- [x] 로컬 `.env.local`의 `KTO_TOUR_API_KEY`, `VITE_KAKAO_MAP_APP_KEY` 존재 확인
- [ ] 카카오 서버 장소검색이 필요하면 로컬·Vercel에 `KAKAO_REST_API_KEY` 등록 확인
- [ ] (이전 세션에서 조사한) 새 API 후보 4종 — 전부 **라이브 호출로 포항 데이터 존재 여부를 먼저 확인해야** 착수 가능. 위 키가 있어야 테스트 가능:
  - `KorWithService2`(무장애여행) — 교통약자 코스 확장용 실 필드 확인됨(`detailWithTour2`), 포항 콘텐츠 존재 여부 미확인
  - `Odii`(오디오가이드) — `audioUrl` mp3 링크 존재, 전국 표본에 포항 언급 없어 실제 커버리지 미확인
  - `TatsCnctrRateService`(관광지집중률 예측) — 혼잡도 회피 기능의 유일한 후보, 포항 스팟 포함 여부 미확인, contentId 없어 이름 매칭 필요
  - `KorPetTourService2`(반려동물동반여행) — 필드는 전부 자유텍스트라 구조화 파싱 필요, 데이터량도 적음(표본 65건)
- [ ] `D:\PARA` 경로 안 node.exe가 파일을 지우려 하면 강제종료되는 환경 문제 — 원인 미상(OneDrive 등 동기화 클라이언트 의심). `scripts/sync-tour-data.mjs`의 `unlink` 패턴을 `rename`으로 수정 필요(§9, `build-transit-graph.mjs`는 이미 적용됨)

---

## Phase 1 — 노선망 크롤링 ✅ 완료

- [x] `npm run build:transit-graph` 실행
- [x] `npm run validate:transit-graph` — 정류장 2,006개, 노선 196개, 패턴 329개 통과
- [x] 방향 confidence 확인 — high 329 / medium 0 / low 0
- [ ] `scripts/validate-transit-graph.mjs`의 `REFERENCE_TRIPS` 6개 구간을 카카오맵 실측으로 채우기
- [x] `public/data/pohang-transit-graph.json` 생성 및 실그래프 로딩 확인

## Phase 2 — 라우팅 코어 ✅ 완료

- [x] `src/lib/routing/` 라우팅 모듈 및 실시간 방향 필터, 91개 테스트 통과
- [x] 방향 전환 종점 공유 — 공공 API의 연속 order에서 방향값이 바뀌는 첫 정류장을 이전 방향의 종점에도 포함. 기존 정적 그래프 122개 경계 보정
- [x] 택시 선호를 `비허용 / 억제 / 허용`으로 분리. 비허용은 택시 후보 제외, 억제는 대중교통 우선
- [x] 걷기 상한을 만족하는 버스가 없을 때 최선의 버스를 경고와 함께 보존
- [x] 걷기 상한은 후보 삭제가 아닌 추천 단계에서 적용하고, `최소 걷기`는 허용된 교통수단 중 실제 도보가 가장 짧은 경로를 추천
- [x] 가장 빠른 버스와 15분 이내인 서로 다른 노선 조합을 최대 3개 보존하고 `다른 버스`·노선 번호 표시. 장소·노선 하드코딩 없이 10개 지점의 왕복 90조합 검사(위반 0건)
- [x] 동일 버스 번호 조합의 승하차 변형은 카드 하나로 통합
- [x] 노선 유형별 차내속도·정차시간과 정적 첫 승차 기대 대기 보정
- [x] 포항 전역 40개 장소·4개 시간대·6,240조합 검사 — 최소 걷기 역전, 동일 노선 중복, 택시 비허용 위반, 추천 누락, 시간값 오류 각 0건
- [ ] (선택) `config.js`의 `// VERIFY` 값 실측 확인 — 버스요금/무료환승/택시요율/순항속도. **데모 전 필수.**

## Phase 3 — UI ✅ 완료 (2026-07-30, 데모 노선망 기준)

- [x] `src/state/PreferencesProvider.jsx` — localStorage(`ddubeok.preferences.v1`) + Context
- [x] `src/hooks/useGeolocation.js` — 비보안 오리진 폴백, 실패 시 포항역 + 명시적 안내
- [x] `src/services/transitGraph.js` — 실그래프 fetch, 없으면 데모 그래프로 자동 대체(라우팅 폴더 밖, fetch 허용 영역)
- [x] `KakaoMap.jsx` 확장 — `paths`(구간별 스타일 폴리라인 배열), `fitBounds`, `polylinesRef`(배열). 기존 `polylineCoordinates`/`markers` prop 하위호환 유지
- [x] `src/components/route/` — `RouteOptionCard`(비율 모드 스트립), `RouteLegList`, `PlaceSearchField`, `WalkSpeedSetting`, `ConfidenceBadge`, `FarePill`
- [x] `src/pages/RoutePlanner.jsx` → `/route?from=&to=&at=` — URL에 상태 보존, 새로고침·공유 가능
- [x] `src/pages/RouteDetail.jsx` → `/route/plan/:index` — 같은 URL 파라미터로 카드 목록을 재계산해 index번째를 보여줌(카드를 별도로 들고 다니지 않음)
- [x] 진입점 3곳 배선 — POIDetail "여기로 길찾기" 버튼(최상단), MapView 검색행 "길찾기" 버튼, Home 히어로 CTA 아래 보조 링크. BottomNav 4탭 유지
- [x] `MapView.jsx`의 `TODO(mock)` 가짜 택시/버스 비교기 → `src/lib/routing`의 실제 `planCandidates` 계산으로 교체. 비교 후보가 없으면(데모 그래프 커버리지 한계) **가짜 숫자 대신 아예 안 보여줌**
- [x] `src/lib/routing/accessibility.js` 신규 — 뚜벅이 접근성 등급(최근접 정류장 거리 + 최선 배차)을 실제로 계산. `MapView.jsx`의 발자국 아이콘이 이제 고정값 2 대신 실제 등급을 씀(등급 미계산 시 전부 비활성 표시, 가짜 중간값 금지)
- [x] 색상은 신규 정의 없이 `src/index.css` 토큰 재사용

### 이번 Phase 3 작업 중 고친 버그

- [x] **무한 렌더 루프**: `KakaoMap`의 `paths`/`markers`/`polylineCoordinates` 기본값이 매 렌더 새 배열 리터럴이라, Kakao 지도의 `idle` 이벤트 → `setMapRevision` 재렌더와 맞물려 무한 루프가 됐다. 모듈 스코프 `EMPTY_ARRAY` 상수로 고정하고, `MapView.jsx`의 `polylineCoords`도 `useMemo`로 감쌌다. **새 페이지에서 `KakaoMap`에 배열 prop을 넘길 때 항상 안정된 참조(useMemo 또는 모듈 상수)를 쓸 것.**

## Phase 4 — 실시간 (기본 연동 완료)

- [x] `src/services/transitRealtime.js` 작성 — 검색당 도착정보 최대 2개, 선택 경로 첫 버스 위치정보 1개, 동시성 2로 제한
- [x] `search.js`의 `refineWithRealtime(plans, arrivalsByStopId, ctx)` 배선
- [x] `BusLcInfoInqireService` 위치 API 연결 및 경로 상세 차량 마커 표시
- [x] 선택 패턴의 승차 정류장으로 접근 중인 차량만 남기는 상·하행 방향 필터
- [x] 실시간 API 실패·0건 시 기존 배차 기준 경로 유지
- [x] 도착 API의 `arrivalSeconds`를 정류장 도착시각이 아닌 API 조회시각에 더하도록 기준점 수정
- [ ] `busTiming.js`의 `calibrationSampleFromArrival` EWMA 자가보정 배선
- [x] `RouteDetail.jsx` 자동 API 반복 호출 제거, 선택 경로 수동 새로고침과 60초 쿨다운 적용
- [x] 실시간 조회 사이에는 API 없이 버스 남은시간을 로컬 카운트다운하고 마지막 갱신 시각 표시
- [x] 첫 버스 남은시간과 접근 도보·정류장 도착 후 대기를 구분해 표시하고 내부 확신도 문구를 실시간/배차 기준으로 교체
- [x] 실시간 재정렬 뒤 상세 카드가 바뀌지 않도록 경로 서명을 URL에 저장
- [x] `supplementaryApis.js`의 기존 `loadBusArrivals`는 캐시 없이 유지하고 길찾기 전용 캐시 로더를 분리

## Phase 5 — 경관·슬랙·택시브리지 (미착수)

- [ ] `scripts/build-scenic-paths.mjs` 신규 — 두루누비 `gpxUrl` 7개에서 해파랑길 폴리라인 추출
- [ ] `src/lib/routing/scenic.js` 신규 — 250m 격자 점수화. **해안선 근접도는 별도 신호로 넣지 말 것**
- [ ] `src/data/scenicOverrides.json` 신규
- [ ] `src/lib/routing/slack.js` 신규 — 대기 8분 이상 구간 제안 3종. **순위 계산에는 절대 반영 금지**
- [ ] `src/data/walkBarriers.json` 신규 — 형산강·포스코 단지 등 하드 장벽 보정
- [ ] `scripts/probe-arrivals.mjs` 신규 — 버스 순항속도 실측

## Phase 6 — Track A ↔ Track B 통합 (부분 완료)

- [x] `MapView.jsx` 뚜벅이 접근성 등급을 실제 값으로 연결 (accessibility.js, 위 Phase 3 참고)
- [x] `MapView.jsx`의 가짜 택시/버스 비교기 실제 비교기로 교체 (위 Phase 3 참고)
- [ ] `Conditions.jsx:28` — `navigate('/courses')` 직전 답변 저장 + 한국어 라벨→enum 매핑 배선
- [ ] `TravelStyle.jsx` 저장 버튼 no-op 해소
- [ ] `Conditions`/`TravelStyle`에서 저장한 선호도를 `PreferencesProvider`와 연결(현재 `/route`와 `/courses` 플로우가 선호도를 공유하지 않음 — `/route`는 이번에 만든 자체 선호도 패널을 씀)

## 명시적으로 하지 않을 것 (데이터 한계)

- [ ] UI 문구로 명시: 버스 노선 형상(직선 근사), 시간표(배차간격뿐), 택시 ETA(32km/h 고정), 저상버스 계획 미제공
- [ ] 분위기 칩(바다/시장/야경/골목/힐링/사진) 매칭 로직은 라우팅에서 제외하거나 약한 경관 가중 넛지로 축소
- [ ] `cityCode='37010'` 밖 지역 검색 시 빈 결과 대신 "도보+택시 + 이 지역은 버스 정보가 없습니다" 명시 반환

## 데모 전 필수 확인

- [ ] `config.js`의 `// VERIFY` 표시 5개 값 실측 (특히 택시 요율)
- [ ] `useGeolocation.js` LAN(`http://192.168.x.x`) 환경에서 실제 폰으로 테스트
- [ ] 로컬 `.env`에 `KAKAO_REST_API_KEY`/`KTO_TOUR_API_KEY` 채워서 카카오맵·장소검색이 실제로 뜨는지 확인(지금은 정적 폴백만 검증됨)
