# 개발 계획 — 보행자 우선 다중경로 길찾기

> 지금까지 한 일과 그 이유는 [history.md](./history.md)에 있다. 이 문서는 **앞으로 할 일**만 다룬다.
> 기획 문서: `Ddubeok_Pohang_doc/docs/spec/ddubeok_pohang_service_plan.md`

> https://claude.ai/code/artifact/7b431db2-d666-4b04-af8f-a7fd6e5a6c76

---

## 목표

포항에서 **차 없이 이동 가능한 경로를, 여러 선택지로** 추천하는 길찾기를 만든다.

기존 길찾기는 배차간격이 짧은 대도시를 전제로 "최단시간 1개"를 낸다. 배차가 20~60분인 포항에서는 그 전제가 무너져 못 타는 버스를 추천하고, 택시가 압도적인 구간을 숨기고, 중간 하차를 고려하지 못한다.

**차별점은 "정직함"이다.** 추정치는 추정치라 하고, 확신도가 낮으면 낮다고 하고, 못 타는 버스는 못 탄다고 한다.

---

## 현재 상태

| 계층 | 상태 |
|---|---|
| 라우팅 코어 (순수 로직) | ✅ 완료 · 테스트 72개 통과 |
| 노선망 크롤링 스크립트 | ✅ 코드 완료 / ⛔ **미실행** (TAGO API 키 필요) |
| 화면(UI) | ⬜ 미착수 |
| 실시간 도착정보 연동 | ⬜ 미착수 |
| 경관 점수 · 슬랙 제안 | ⬜ 미착수 |
| 기존 화면과의 통합 | ⬜ 미착수 |

지금 `npm run try:route`를 실행하면 데모 노선망으로 추천 결과를 터미널에서 볼 수 있다.

---

## 즉시 처리 — 크롤링 (선행 조건)

**이게 끝나야 UI를 진짜 데이터로 검증할 수 있다.**

```powershell
$env:TAGO_API_KEY='발급받은키'
npm run build:transit-graph      # 중단돼도 재실행하면 캐시에서 이어감
npm run validate:transit-graph   # 반드시 실행
```

- 개발계정 1,000회/일 · 전체 크롤에 약 1,000~1,500회 → **1~2일에 나눠 진행**
- **운영계정 상향을 지금 신청할 것.** 승인에 시간이 걸리고, 일정에서 리드타임이 가장 긴 항목이다
- 검증 후 `low` confidence 패턴이 많으면 `src/data/transitPatternOverrides.json`으로 수동 보정

### 함께 처리할 확인 사항

`src/lib/routing/config.js`의 `// VERIFY` 값들. **한 파일만 리뷰하면 된다.**

| 값 | 현재 | 확인처 |
|---|---|---|
| 포항 시내버스 성인 카드요금 | 1,500원 | 포항시청 교통행정과 |
| 무료환승 정책 | 1회 / 30분 | 동일 |
| 경북 중형택시 기본요금 | 4,800원 / 2km | 경상북도 운임·요율 고시 |
| 택시 거리요금 | 132m당 100원 | 동일 |

택시 요율이 특히 중요하다 — "택시가 이득" 카드가 사용자에게 구체적 금액을 약속하는 근거다.

---

## Phase 3 — 길찾기 화면 ⭐ 공모전 스크린샷이 나오는 단계

정적 그래프만으로 완전히 동작한다(실시간 없이도).

### 페이지

**`MapView.jsx`를 확장하지 않는다.** 977줄에 죽은 코드가 섞여 있어 상속하면 손해다. `KakaoMap`만 재사용한다.

- **`src/pages/RoutePlanner.jsx`** → `/route`
  출발/도착 입력, 출발시각, 선호도 요약 칩(걷기·예산·택시·걸음속도), 결과 카드 목록.
  전체화면 지도 위 바텀시트(기존 `SpotBottomSheet` 패턴).
  URL에 상태 보존: `/route?from=<spotId|lat,lng>&to=...&at=<ISO>` — 새로고침·공유 모두 동작
- **`src/pages/RouteDetail.jsx`** → `/route/plan/:index`
  구간별 스텝, 구간별 지도 포커스, 정류장 도착정보 새로고침

### 컴포넌트 — `src/components/route/`

- **`RouteOptionCard`** — 라벨 칩 / 소요시간 + 도착시각 / 요금 / 도보 / **비율 모드 스트립** / 확신도 점 / 헤드라인 경고
  > 모드 스트립(회색 도보·빗금 대기·파랑 버스·주황 택시를 시간 비율로 그린 가로 막대)이 핵심이다. 어떤 텍스트보다 트레이드오프를 빠르게 전달한다
- `RouteLegList` — 세로 타임라인. **MapView의 `.timeline` CSS를 재사용하지 말 것** (편집모드와 엉켜 있다)
- `PlaceSearchField` — 로컬 `loadTourSpots()` 즉시검색 + `searchAdditionalPlaces()` 300ms 디바운스 + "현재 위치"
- `WalkSpeedSetting`, `ConfidenceBadge`, `FarePill`

색상은 새로 정하지 않는다. `src/index.css:3-29` 토큰이 그대로 맞는다 — 도보 `--text-light`, 버스 `--primary-color`, 택시 `--secondary-color`.

### KakaoMap 확장

기존 동작을 깨지 않으면서 구간별 스타일을 지원한다.

```jsx
function KakaoMap({
  markers = [], polylineCoordinates = [],   // 기존 prop, 계속 동작
  paths = [],        // 신규: [{id, coordinates, strokeColor, strokeStyle, ...}]
  fitBounds = null,  // 신규: 경로 전체를 화면에 담는다 (flyTarget은 중심만이라 불가)
  flyTarget = null, onMarkerClick = () => {},
})
```
- `polylineRef`(단일) → `polylinesRef`(배열). 언마운트 정리도 함께 수정
- `paths`가 비어 있으면 기존 `polylineCoordinates`를 지금과 **똑같은 스타일**로 그린다 → `MapView.jsx:689`는 픽셀 단위로 동일하게 렌더
- 호출부에서 `paths`를 `useMemo`로 감쌀 것 (이펙트 deps가 참조 비교)

### 상태 저장

**`src/state/PreferencesProvider.jsx`** — localStorage(`ddubeok.preferences.v1`) + Context를 **둘 다** 쓴다. 요구가 다르기 때문이다:
- 새로고침 내구성(조건 답변·걸음속도) → localStorage
- 라우트 간 반응성(설정 바꾸면 결과가 즉시 재정렬) → Context

`normalizePreferences(raw)`로 모든 필드를 enum에 clamp할 것. 오래된/손상된 blob이 앱을 죽이면 안 된다. localStorage 접근은 전부 try-catch (Safari 사생활 모드는 쓰기에서 throw).

### 위치 정보

**`src/hooks/useGeolocation.js`**

⚠️ **비보안 오리진 주의.** geolocation은 https 또는 localhost에서만 동작한다. Vercel과 `vite dev` localhost는 괜찮지만 **폰으로 LAN `http://192.168.x.x` 접속 시 조용히 실패한다.** 데모 준비 중 반드시 물리는 지점이다.

실패 시 포항역(36.0179, 129.3435) 폴백 + **눈에 보이는 안내.** 조용한 오답은 금지.

### 진입점

`BottomNav`는 **4탭 유지** (5번째 탭은 비좁다). 대신:
- `POIDetail`의 "길찾기" 버튼 → `/route?to=<spot.id>` ← **의도가 가장 강한 진입점**
- `MapView` 검색행의 "길찾기" 버튼
- `Home`의 `/conditions` CTA 아래 보조 카드

---

## Phase 4 — 실시간 도착정보

**`src/lib/routing/realtimeClient.js`** — 라우팅 폴더에서 `fetch`를 쓰는 **유일한** 파일.

- 호출 대상: 각 경로의 **첫 버스 승차 정류장만**, 중복 제거. `routeId` 없이 호출하면 한 번에 그 정류장의 전 노선이 온다
- **검색당 8회 이하**, 동시성 4, TTL 20초 캐시
- `search.js`의 `refineWithRealtime(plans, arrivalsByStopId, ctx)`가 이미 준비돼 있다 — 구조는 그대로 두고 시간만 다시 계산한다
- 결과 화면에서 30초 자동 갱신(`visibilityState === 'visible'`일 때만), 20회 후 "계속 보기" 버튼. 항상 "N초 전 기준" 표시

> `supplementaryApis.js:63`의 `loadBusArrivals`가 캐시 없는 `fetchJson`을 쓰는 건 **의도적이다. 건드리지 말 것** — `POIDetail`의 수동 새로고침 의미가 깨진다.

### 속도 자가보정

`calibrationSampleFromArrival`이 이미 있다. 도착정보의 `remainingStops`와 그래프의 `cumMeters`로 실제 버스 속도를 역산해 `localStorage['ddubeok.transit.calibration.v1']`에 누적한다(routeType별, EWMA, 표본 5개부터 적용).

**검색할 때마다 추정 모델이 조용히 정확해진다.** 배선만 하면 된다.

`scripts/probe-arrivals.mjs`도 작성할 것 — 번화한 정류장 5곳의 실제 속도를 역산해 출력한다. **`BUS_CRUISE_KMH = 22`를 확정하기 전에 실행할 것.** 기본 상수를 추측이 아니라 측정으로 정한다.

### 저하 사다리 (UI 표시)

| 조건 | 표시 |
|---|---|
| 실시간 있음 | 초록 · "실시간" |
| 없지만 운행시간 내 | 주황 · "배차 20분 기준" |
| 배차간격도 모름 | 회색 · "배차 정보가 없어 30분 간격 가정" |
| 첫차/막차 밖 | 강등 · "운행 종료 (첫차 05:30)" |
| TAGO 전체 장애 | 배너 · "실시간 정보를 불러올 수 없어 예상 시간으로 안내합니다" |

마지막 줄이 사전 크롤링의 보상이다 — **TAGO가 죽어도 길찾기가 동작한다.** 심사 데모 안정성에 직결된다.

---

## Phase 5 — 경관 · 슬랙 · 택시 브리지

### 경관 점수 (실패사례 4 완성)

- `scripts/build-scenic-paths.mjs` — 두루누비 `gpxUrl` 7개에서 해파랑길 폴리라인 추출 → `public/data/pohang-scenic-paths.json`
- `src/lib/routing/scenic.js` — 250m 격자, 0~1 점수

| 신호 | 가중 |
|---|---|
| 해파랑길 근접 (0m→1.0, 400m→0) | 0.40 |
| 300m 내 관광지 밀도 | 0.20 |
| 300m 내 자연/문화/역사 태그 밀도 | 0.20 |
| 200m 내 먹거리·쇼핑 밀도 (거리 활기) | 0.15 |
| 공단 구역 페널티 | −0.25 |

> 해안선 근접도를 **별도 신호로 넣지 말 것.** 포항에서는 해파랑길 GPX가 곧 해안선이라 이중계산이 된다.

- `src/data/scenicOverrides.json` — 자동값 **위에** 병합, 오버라이드 항상 승. 영일대 해변산책로·죽도시장 골목 등 확실한 구간만 손으로

훅은 이미 뚫려 있다: `materializePlan(structure, ctx)`의 `ctx.scenicScoreFor(from, to)`. 지금은 항상 0을 반환한다.

### 슬랙 제안 ("대기는 죽은 시간이 아니다")

`src/lib/routing/slack.js` — 대기 8분 이상 구간에 제안 3종:
- **한 정거장 더 걸어가기** — 같은 노선의 다음 정류장까지 걸어서 버스보다 먼저 도착할 수 있으면. 대기는 줄고 도착시각은 같고 구경은 늘어난다
- **근처 구경** — 반경 내 관광지를 최대 3곳. `체류분 = 대기분 − 왕복도보 − 3분 버퍼`, 5분 이상일 때만
- **늦게 출발** — 항상 제안. 대부분의 사람이 실제로 원하는 것

> ⚠️ **순위에는 절대 반영하지 말 것.** 대기를 할인하면 "구경거리 많은 1시간 대기"가 직통 버스를 이기는 잘못된 결과가 나온다. 랭킹은 실제 시계 시간에 정직해야 하고, 슬랙은 대기 스텝 안의 표현 레이어일 뿐이다.

### 도보 장벽

`src/data/walkBarriers.json` — 형산강·포스코 단지는 하드 장벽이라 직선거리 × 1.35가 **2~3배** 어긋난다. 강 폴리라인과 교량 지점을 손으로 등록해 우회 경유로 계산한다. `geo.js`에 `crossesBarrier(a, b, barriers)` 시그니처가 이미 열려 있다.

---

## Phase 6 — 기존 화면과 통합

- **`Conditions.jsx:28`** — `navigate('/courses')` 직전에 답변을 저장한다. 현재 마법사 4단계 답변이 **통째로 버려지고 있다**.
  **이동 대상은 `/courses` 그대로 유지** (코스 플로우는 이번에 건드리지 않는다). 한국어 라벨 → enum 매핑 필요
  > 어휘 불일치 주의: 마법사는 `최소 걷기`, `courses.js`는 `조금 걷기`
- **`TravelStyle.jsx`** — "걷는 속도" 섹션 추가(느림 3.3 / 보통 4.0 / 빠름 4.8 km/h + "1km를 N분에 걸어요"). **저장 버튼(:33)이 현재 no-op**이니 함께 배선
- **`MapView.jsx`의 `TODO(mock)`** — 하드코딩된 가짜 택시/버스 비교("6,500원 절약")를 실제 비교기로 교체. 진짜 숫자 옆에 가짜가 남으면 안 된다
- **공짜 부산물 — 뚜벅이 접근성 등급**: 예약 필드 `accessDesc`/`accessibilityRating`에 산출

| 등급 | 조건 | rating |
|---|---|---|
| 뚜벅이 추천 | 최근접 정류장 ≤300m **그리고** 최선 배차 ≤20분 | 3 |
| 조건부 | ≤600m **또는** 배차 ≤40분 | 2 |
| 택시 필요 | ≤1200m | 1 |
| 비추천 | 1200m 내 정류장 없음 | 0 |

`MapView.jsx:812-818`이 이미 발자국 아이콘으로 렌더하는데 값이 항상 0이라 전부 2로 기본값 처리되고 있다. **기획서 7.1 표가 그대로 채워진다.**

---

## 범위 밖 (이번에 하지 않음)

- **코스 자동생성** — 이음새는 이미 있다. `planCandidates(...)`가 그래프·가중치를 인자로 받으므로, 생성기는 정해진 관광지 목록에 대해 이걸 쌍쌍이 호출하면 된다
- **분위기 칩 매칭** — ⚠️ 데이터에 vibe 태그가 **전혀 없다**. `tags`는 12개 카테고리명뿐이다. 라우팅에서 빼거나 약한 경관 넛지로만 축소할 것. **없는 능력을 있는 것처럼 암시하지 말 것**
- 실제 버스 노선 형상, 진짜 시간표, 교통량 반영 택시 ETA, 저상버스 계획 — 전부 데이터가 없다

---

## 지켜야 할 규칙

1. **`src/lib/routing/`은 순수 모듈이다.** React·DOM·`fetch` 금지. `fetch`는 `realtimeClient.js`에만.
   → node에서 직접 테스트할 수 있고, 코스 생성기가 재사용할 수 있다
2. **`search.js`의 하차 후보 전수 스캔에 조기 종료를 넣지 말 것.** 우회 노선에서 목적지를 못 찾는다. 실제로 이 버그가 있었고 57분 vs 38분 차이를 만들었다 (history.md §4)
3. **가중치를 바꾸면 `npm run check:routing`을 돌릴 것.** 4가지 실패사례가 픽스처로 박혀 있다
4. **추정 시간을 거짓 정밀도로 표시하지 말 것.** 분 단위 반올림, 초 표시 금지, 항상 "예상"
5. `dist/`가 있으면 로컬 빌드가 실패한다 → Git Bash에서 `rm -rf dist` 후 빌드 (환경 문제, history.md §9)

---

## 남은 리스크

| 리스크 | 완화 |
|---|---|
| **차내 소요시간이 데이터에 없다** — 모든 랭킹이 추정 위에 있다 | 실시간 자가보정(Phase 4) + 현실 대조표 + probe 스크립트 + UI의 정직한 표시 |
| API 할당량 — 개발계정 1,000회/일 | 재개 가능한 디스크 캐시. **운영계정 상향을 지금 신청** |
| 요금값 미검증 | `config.js`의 `// VERIFY` 일괄 확인 |
| 상·하행 분리 실패 노선 | `routable: false`로 제외됨. 검증 리포트 보고 수동 보정 |
| 타 시군 커버리지 | `cityCode='37010'` 고정. 정류장 없는 목적지는 도보+택시 + 명시적 안내로 처리 |
