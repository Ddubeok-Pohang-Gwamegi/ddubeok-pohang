# 작업 히스토리 — 보행자 우선 다중경로 길찾기 엔진

> 현재 2차 알고리즘은 [algorithm-v2.md](./algorithm-v2.md), 이 문서는 변경 이력과 과거 검증 기록이다.

> 작성 2026-07-29 · 작업자 Claude (Opus 5) · 이어받는 사람이 바로 작업을 계속할 수 있도록 쓴 문서
> 관련 계획서: `C:\Users\yuyou\.claude\plans\composed-crunching-valley.md`

---

## 최신 변경 — 2026-09-09 카카오 보행시간을 후보 재평가에 반영

- 초기 후보에서 중복을 제거한 보행 구간을 최대 12개까지 카카오 보행 API로 조회한다.
- 카카오 응답의 실제 거리·소요시간·경로선을 보행 resolver에 넣고 후보를 한 번 재계산해 추천 순위와 ETA에 반영한다.
- 호출 실패·쿼터 초과 구간은 OSM 보행 lookup, 그다음 직선거리×1.35 추정으로 안전하게 fallback한다.
- 카카오 `route.legs[].steps[].path.points` 응답 형식을 사용하며, 기존 잘못된 `routes[].sections[].roads[]` 파서는 제거했다.

검증: `npm.cmd run lint -- --quiet`, `npm.cmd run build`, `npm.cmd run check:routing`(100/100) 통과.

---

## 최신 변경 — 2026-09-09 카카오 보행경로 우선 계층

- `/api/walking-route` 서버 프록시를 추가해 카카오 REST 보행 경로(`GET /v2/routing/walk`)를 호출한다. REST 키는 서버 환경변수에서만 사용한다.
- 상세 경로의 보행선은 카카오 응답을 우선 표시하고, 실패·제한 시 기존 OSM 선, 마지막으로 직선 추정선을 유지한다.
- 동일 좌표쌍은 클라이언트 캐시와 Vercel 응답 캐시로 중복 호출을 줄인다. 버스·택시 계산과 기존 후보 순위 로직은 변경하지 않았다.
- `doc/algorithm.md`에 보행 경로 우선순위와 fallback 정책을 기록했다.

검증: `npm.cmd run lint`(기존 경고만), `npm.cmd run build` 통과.

---

## 최신 변경 — 2026-09-09 검색 범위·코스 장소 추가·길찾기 뒤로가기

- `/api/place-search` 결과를 포항시 주소 및 좌표 범위로 서버 필터링해 포항 밖 장소가 노출되지 않도록 했다.
- 사용자 코스 작성 중 지도 검색에 카카오 장소검색을 연결하고, 포항 일반 장소를 코스 스팟 형식으로 추가할 수 있게 했다. 저장된 코스 보기 모드의 검색/추가 제한은 유지한다.
- 장소 상세 모달에 좌표 기반 `이 장소로 길찾기` 버튼을 추가했다.
- 길찾기 화면의 뒤로가기는 브라우저 히스토리 대신 `/map`으로 이동하도록 고쳐 상세↔길찾기 왕복 문제를 방지했다.
- 사전 생성된 OSM 보행 경로가 없는 외부 검색 장소는 기존 fallback(직선×우회계수)을 유지한다.

검증: `npm run lint -- --quiet`, `npm run check:routing`(100/100), `npm run build` 통과.

---

## 최신 인수인계 — 2026-08-05 `main` 역병합·API 실검증·포항 실노선망 생성

> 작성 2026-08-05 · 작업자 Codex (GPT-5) · 다른 팀원의 AI가 이 섹션만 읽고 바로 이어갈 수 있도록 당시 명령, 판단 근거, 남은 문제를 함께 기록한다.

### 15.0 현재 상태 요약

- 작업 브랜치는 `yuykim-algorithm`이며, 원격 `main`의 최신 3개 커밋을 이 브랜치로 병합했다. **이 브랜치를 `main`으로 합치지는 않았다.**
- `.env`의 관광공사·TAGO·카카오 키를 실제 외부 호출로 검사했다. 관광공사, TAGO, 카카오 지도 JavaScript SDK는 정상이다. 카카오 REST는 인증 성공(HTTP 200)이나 장소검색 결과가 0건이라 별도 확인이 필요하다.
- `public/data/pohang-transit-graph.json`을 실제 TAGO 데이터로 생성했다. 이제 `src/services/transitGraph.js`는 데모 그래프가 아니라 이 실그래프를 자동으로 읽는다.
- 그래프 생성 결과는 **정류장 2,006개 · 노선 196개 · 패턴 329개**, 방향 신뢰도는 전부 `high`, 보고서의 `complete=true`, `failures=[]`다.
- `npm run validate:transit-graph` 통과, `npm run check:routing` 76/76 통과, `npm run build` 통과 상태다.

작업 종료 시 Git 상태:

```text
branch: yuykim-algorithm
HEAD: d195166 feat: add Pohang transit graph
origin/yuykim-algorithm: d195166
origin/main: b7d3960
working tree: clean (history.md를 추가하기 직전 기준)
```

관련 커밋:

```text
ed8f24f Merge remote-tracking branch 'origin/main' into yuykim-algorithm
d195166 feat: add Pohang transit graph
```

### 15.1 `main`을 현재 브랜치로 병합한 내용

처음 로컬 `main`만 봤을 때는 현재 브랜치의 조상이어서 병합할 것이 없어 보였다. 그러나 `git fetch origin --prune` 후 원격 `main`에 새 커밋 3개(`e3ed38a`, `5e7ade6`, `b7d3960`)가 확인되어 `git merge origin/main`을 실행했다.

충돌 파일은 4개였고 다음 원칙으로 해결했다.

| 파일 | 병합 결정 |
|---|---|
| `package.json` | 현재 브랜치의 라우팅/그래프 스크립트와 `main`의 `deploy:vercel` 스크립트를 모두 유지 |
| `src/components/KakaoMap.jsx` | `main`의 `forwardRef` + `flyTo()`/`flyToCenter()`를 유지하면서 현재 브랜치의 `paths`, `fitBounds`, 다중 폴리라인, 모듈 스코프 `EMPTY_ARRAY`도 유지 |
| `src/pages/Home.jsx` | 현재 브랜치의 길찾기 CTA(`Navigation`)와 `main`의 최신 홈 데이터/UI 변경을 모두 유지 |
| `src/pages/MapView.jsx` | `main`의 ref 기반 지도 이동을 사용하고, 코스/사용자 코스가 있을 때만 폴리라인을 넘기도록 `isTimelineMode ? polylineCoords : []` 적용 |

병합 직후 빌드, 라우팅 테스트, 린트를 실행했다. 빌드와 테스트는 통과했고 린트는 오류 없이 기존 미사용 코드/Fast Refresh 관련 경고만 남았다.

> 다음 작업자는 `KakaoMap`을 다시 한쪽 버전으로 덮어쓰면 안 된다. 현재 파일은 `main`의 명령형 ref API와 길찾기 상세 화면의 다중 경로선 API를 합친 버전이다. 둘 중 하나라도 빠지면 `/map` 또는 `/route/plan/:index`가 깨진다.

### 15.2 `.env` 및 실제 API 검증 결과

`.env`는 `.gitignore`에 의해 추적되지 않는다. 키 문자열은 출력하지 않고 서버 모듈을 직접 호출해 검증했다.

| API | 결과 | 확인 내용 |
|---|---|---|
| 한국관광공사 `KTO_TOUR_API_KEY` | 정상 | `getTourSpots()`가 `source: live`, 183건 반환 |
| TAGO | 정상 | 포항역 좌표 주변 정류장 11건, 첫 `cityCode=37010` 반환. 별도 `TAGO_API_KEY`가 없으면 코드가 KTO 키를 대체 사용 |
| 카카오 지도 JS `VITE_KAKAO_MAP_APP_KEY` | 정상 | localhost Referer로 SDK 요청 HTTP 200, 스크립트 본문 수신 |
| 카카오 로컬 REST `KAKAO_REST_API_KEY` | 부분 정상 | 인증/HTTP 200은 성공하지만 `포항역` 검색이 `totalCount=0`, `places=[]` |

카카오 REST는 처음에 테스트 옵션을 `x/y`로 잘못 넘겼으나, 이후 서버 함수가 요구하는 `lat/lng`로 다시 호출해도 0건이었다. 따라서 단순 테스트 코드 문제로 결론내리지 말고 아래를 확인해야 한다.

1. 카카오 개발자 콘솔에서 해당 앱의 로컬 API 사용 가능 상태
2. `.env`의 REST 키와 JavaScript 키가 같은 올바른 앱에서 발급된 것인지
3. 실제 개발 서버의 `/api/place-search?query=포항역&lat=36.0179&lng=129.3435&radius=5000` 응답
4. 카카오 측 검색 정책/앱 권한 문제인지, 서버 요청 파라미터 문제인지 원문 응답의 `meta`까지 임시 로깅해 확인

> Vite는 `.env`를 `vite.config.js`에서 `process.env`로 주입하지만, `npm run build:transit-graph`처럼 Vite를 통하지 않는 Node 스크립트는 `.env`를 자동으로 읽지 않는다. 그래프를 다시 만들 때는 현재 셸에 `TAGO_API_KEY` 또는 `KTO_TOUR_API_KEY`를 먼저 설정하거나 스크립트에 안전한 env 로더를 추가해야 한다. 키를 코드/문서/커밋에 넣지 말 것.

### 15.3 실제 포항 버스 그래프 생성

실행 명령:

```powershell
# 현재 PowerShell 프로세스에 키가 들어간 상태에서
npm run build:transit-graph
npm run validate:transit-graph
```

첫 완주 결과:

```text
관광지 시드: 344건
중복 제거 후 조회 시드: 311개
주변 정류장 1단계: 797개
고정점 확장 후 정류장: 2,006개
노선: 196개
운행 패턴: 329개
방향 신뢰도: high 329 / medium 0 / low 0
첫 완주 API 호출: 1,395회
첫 완주 캐시 적중: 562회
```

첫 완주에서는 상류 API의 일시 오류 6건 때문에 보고서가 `complete=false`였다. 같은 명령을 다시 실행하자 캐시 1,907건을 재사용하고 누락 요청 1건만 실제 호출해 `complete=true`, `failures=[]`가 됐다. **상류 오류가 있으면 파일을 버리거나 `--refresh`로 전부 다시 받지 말고 먼저 동일 명령을 재실행할 것.**

최종 산출물:

```text
public/data/pohang-transit-graph.json
scripts/out/transit-graph-report.json   # gitignore 대상, 로컬 보고서
scripts/.cache/transit/                 # gitignore 대상, 재수집 캐시
```

최종 보고서 주요 값:

```text
complete: true
quotaExhausted: false
failures: 0
배차 정보: 195/196개 노선
인근 정류장 연결 관광지: 334/344곳
```

배차 정보가 없는 유일한 노선은 `PHB350000563` (`임시노선`)이다. 1.2km 이내 정류장이 없어 도보·택시만 안내되는 관광지 10곳은 다음과 같다.

- 포항신항
- 오션힐스포항CC
- 울릉크루즈여객터미널
- 포항CC
- 영일만항국제여객터미널
- 보경사12폭포
- 포항영일만항여객쉼터
- 하옥계곡
- 내연산 보경사 시립공원
- 에코팡팡랜드 오토캠핑장

이 10곳은 오류로 숨기지 말고 UI에서 “인근 버스 정보가 없어 도보·택시로 안내합니다”처럼 명시하는 편이 프로젝트의 정직함 원칙과 맞다.

### 15.4 그래프 검증기에서 바꾼 판단

최초 검증은 실패 27건을 냈다.

- 기존 `POHANG_BBOX` 밖 정류장 23개
- 연속 정류장 간 5km 이상인 패턴 4개

원데이터를 확인한 결과 경계 밖 정류장은 포항 노선이 경주·영천 인접 지역까지 운행하며 포함한 실제 정류장이었다. 장거리 패턴 4개도 TAGO의 `direction` 값이 전 정류장에 명시된 `confidence: high` 패턴으로, 상·하행 미분리가 아니라 외곽·급행 구간이었다.

그래서 `scripts/validate-transit-graph.mjs`를 다음처럼 보완했다.

- 포항 핵심권 밖이지만 지역 서비스권 안인 정류장: 실패가 아니라 경고
- 지역 서비스권마저 벗어난 좌표: 계속 실패
- 5km 이상 장거리 구간이며 `confidence: high`: 외곽·급행 경고
- 5km 이상이며 방향 신뢰도가 `medium/low`: 상·하행 미분리 의심으로 계속 실패

최종 검증은 **통과하면서 경고 137건**을 남긴다.

- 인접 지역 정류장 23건
- 방향이 명확한 장거리 구간 4건
- 기점 이탈 단조성 80% 미만인 왕복/굴곡 노선 경고 110건

경고를 없애기 위해 데이터를 임의 삭제하거나 임계값을 무작정 넓히지 말 것. 특히 장거리 4개는 다음 실제 구간이었다.

```text
PHB350000454 기계       현내리 → 두마, 약 5.36km
PHB350000456 기계       현내리 → 두마, 약 5.36km
PHB350000553 흥해       대련3리마을회관 → 성곡1리, 약 5.50km
PHB350000617 기계(희망) 기계환승센터 → 기북합동정류소, 약 7.69km
```

### 15.5 실행 검증 결과

```text
npm run validate:transit-graph  통과
npm run check:routing           76 통과 / 0 실패
npm run build                   통과
```

`npm run try:route`의 실그래프 대표 결과(10:00, 포항역 → 죽도시장):

```text
추천 버스: 45분, 1,500원, 도보 602m
  시청 정류장까지 도보 → 216(기본) → 홈플러스(오거리) → 목적지 도보
택시: 6분, 5,700원
  4,200원을 더 내고 39분 절약
후보 55개 → Pareto 3개 → 카드 2개
```

이 실행에서 탐색 평가 50,000회를 모두 사용했다는 경고가 나왔다. 결과는 약 66ms에 생성되어 당장 성능 문제는 아니지만, 실제 모바일에서 여러 구간을 연속 계산할 때는 프로파일링할 것. **§4에 기록된 우회 노선 전수 스캔을 성급하게 잘라 해결하면 안 된다.**

검증기의 `REFERENCE_TRIPS` 6건은 아직 전부 비어 있다. 현재 검증 통과는 구조적 무결성 통과이지 실제 지도 대비 시간 정확도 통과가 아니다. 다음 6개는 카카오맵/네이버지도 결과로 노선번호와 시간을 채워야 한다.

1. 포항역 → 죽도시장
2. 포항역 → 호미곶
3. 시외버스터미널 → 영일대해수욕장
4. 구룡포 → 포항역
5. 포항역 → 내연산
6. 죽도시장 → 포스코

### 15.6 Windows 빌드 환경 주의

§9의 `D:\PARA` Node 삭제 문제는 여전히 재현된다. 기존 `dist`가 있을 때 Vite가 이를 비우려 하면서 Node가 `-1073740791`로 종료됐다. 소스/번들 오류가 아니었다.

이번에는 기존 `dist`를 PowerShell로 시스템 임시 폴더에 이동한 뒤 다시 빌드했고 정상 통과했다.

```text
임시 백업 당시 위치:
C:\Users\yuyou\AppData\Local\Temp\ddubeok-build-backups\dist-e240034d57494770b996796954418a31

최종 번들:
JS 803.84KB (gzip 203.57KB)
CSS 128.22KB (gzip 26.04KB)
```

500KB 초과 청크 경고는 남아 있다. 코드 분할은 제출 전 품질 개선 항목이지만 기능 블로커는 아니다. 새 AI가 빌드 실패를 코드 회귀로 오판하지 않도록 기존 `dist` 유무와 종료 코드를 먼저 볼 것.

### 15.7 다음 작업 우선순위

#### P0 — 실제 서비스 동작 확인

1. `npm run dev` 후 `/route`와 `/map`이 `isDemo=false`로 실그래프를 쓰는지 브라우저에서 확인
2. `/api/place-search`의 카카오 REST 0건 문제 해결
3. 실제 휴대폰 HTTPS 환경에서 카카오 지도, 위치 권한, 길찾기 전체 흐름 확인
4. 위 `REFERENCE_TRIPS` 6건을 실지도와 대조
5. `src/lib/routing/config.js`의 `// VERIFY` 값(버스요금·환승·택시요율·속도) 실측

#### P1 — 사용자 설정 통합

- `Conditions.jsx`의 답변을 이동 전에 저장하고 한국어 라벨을 enum으로 변환
- `TravelStyle.jsx` 저장 버튼 no-op 해소
- 두 화면의 설정을 `PreferencesProvider`와 연결해 `/courses`와 `/route`가 같은 선호도를 사용하도록 정리

#### P2 — 실시간 버스

- `src/lib/routing/realtimeClient.js` 작성
- 필요한 정류장만 검색당 8회 이하로 조회
- 기존 `refineWithRealtime` 호출부 연결
- RouteDetail에 30초 갱신과 “N초 전 기준” 표시
- 실패 시 현재 배차간격 기반 결과로 조용히 폴백

#### P3 — 제출 품질

- 한국관광공사 OpenAPI, TAGO, 카카오 출처와 갱신 시각 표시
- 직선 노선 형상·배차간격 추정·택시 고정속도·저상버스 미제공 한계 고지
- iOS Safari/Android Chrome 스모크 테스트
- JS 코드 분할과 기존 린트 경고 정리

### 15.8 다음 AI가 시작할 때 실행할 명령

```powershell
git status --short --branch
git log --oneline --decorate -5
npm run validate:transit-graph
npm run check:routing
npm run try:route
```

브라우저 테스트 전에는 `.env`의 값을 출력하지 말고 변수 이름 존재 여부만 확인한다. 그래프를 다시 생성해야 하는 명확한 이유가 없다면 `--refresh`를 쓰지 말 것. 현재 캐시와 완전한 그래프가 있으므로, 다음 작업은 재크롤링보다 **카카오 검색 문제·실지도 대조·설정 통합·실시간 배선**이 우선이다.

---

## 0. 세 줄 요약

- **한 일**: 포항형 길찾기 엔진의 **순수 로직 계층**을 전부 만들고 테스트 72개로 검증했다. 화면(UI)은 아직 없다.
- **못 한 일**: 실제 버스 노선망 크롤링(TAGO API 키가 없어서), 그리고 Phase 3~6(UI·실시간·경관·통합).
- **바로 확인하는 법**: `npm install` 후 `npm run try:route` — 터미널에 추천 경로 카드가 출력된다.

---

## 1. 왜 이걸 만드는가 (배경)

기획자가 지적한 문제는 "기존 길찾기가 포항에서는 틀린 답을 준다"는 것이다. 구체적으로 5가지:

| # | 문제 | 원문 |
|---|---|---|
| 1 | 못 타는 버스를 추천 | "버스가 3분 뒤에 오는데 거기까지 걸어서 20분거리인데 그 버스를 타라고 추천해" |
| 2 | 택시 우위를 숨김 | "택시로 15분에 6천원인데 2시간 걸리는 버스를 추천해" |
| 3 | 중간 하차 미고려 | "버스 하나를 쭉 타서 1시간인데 중간에 내려서 10분만 걸으면 30분" |
| 4 | 걷는 경험의 가치 무시 | "버스가 너무 없는데 이쁜 길이면 30분까지는 걸어도 되는데" |
| 5 | 선택지가 하나뿐 | "시간 돈 거리 등등을 고려해서 다양한 루트를 보여줬으면" |

근본 원인: 기존 길찾기는 **배차간격이 짧은 대도시**를 전제로 "최단시간 1개"를 낸다. 포항은 배차가 20~60분이라 그 전제가 무너진다.

**설계 원칙은 "정직함"이다.** 추정치는 추정치라고 표시하고, 확신도가 낮으면 낮다고 말하고, 못 타는 버스는 못 탄다고 말한다. 이게 기존 길찾기와의 진짜 차별점이고, 공모전 심사에서도 이 지점이 설명하기 쉽다.

---

## 2. 확정된 설계 결정 (기획자와 합의됨)

1. **1차 산출물은 `/route` A→B 길찾기 화면.** 코스 자동생성은 그다음. 단, 라우팅 코어는 코스 생성기가 그대로 재사용할 수 있게 만들어 뒀다.
2. **노선망은 사전 크롤링해 정적 JSON으로 배포.** 실시간 도착정보만 조회 시점에 호출. → TAGO가 죽어도 길찾기가 동작한다.
3. **도보 = 직선거리 × 우회계수(1.35).** 사용자가 걷는 속도(느림/보통/빠름)를 고른다. GPS 실측은 나중에 "제안"만 하고 자동 적용하지 않는다.
4. **경관 점수는 기존 데이터에서 자동 산출**하되, 수동 오버라이드 파일로 덮어쓸 수 있게 한다.

---

## 3. 지금까지 한 일

### Phase 0 — 블로커 3개 (완료)

이 세 가지를 먼저 고치지 않으면 나머지가 진행 불가능했다.

| 파일 | 변경 | 왜 |
|---|---|---|
| `server/supplementary-api.mjs:431` | `getBusRouteStops` 정규화에 `direction: toNumber(item.updowncd)` 추가 | TAGO는 상행·하행 정류장을 **한 배열에 섞어서** 준다. 이 필드가 없으면 노선 그래프를 만들 수 없다. 프론트엔드 호출자가 0개라 순수 추가로 안전 |
| `src/components/KakaoMap.jsx:74` | props 기본값 (`markers = []` 등) | 기존엔 무조건 역참조(`markers.filter`)해서 신규 페이지가 마운트조차 안 됨 |
| `src/pages/MapView.jsx:198` | 정의되지 않은 `loadSpotEnrichment(spot)` 호출 블록 삭제 | 존재하지 않는 함수였다. 주소·이미지가 빈 마커를 클릭할 때마다 `ReferenceError`. 같은 보완을 `POIDetail.jsx`의 `enrichGenericSpot`이 이미 하고 있어 기능 손실 없음 |

추가로 `MapView.jsx`의 가짜 택시/버스 비교(하드코딩된 "6,500원 절약")에 `TODO(mock)` 주석을 달았다. **Phase 6에서 실제 비교기로 교체할 것.** 진짜 숫자 옆에 가짜가 남으면 안 된다.

> `MapView.jsx`의 나머지 잡동사니(죽은 Leaflet import, 미사용 state)는 **일부러 손대지 않았다.** 무해하고 범위 밖이다.

### Phase 1 — 노선망 크롤링 (코드 완료, 실행 대기)

**핵심 난제: TAGO에는 "전체 노선 목록" API가 없다.** 정류장을 순회하며 노선을 발견해야 한다.

`scripts/build-transit-graph.mjs`:
- **시드**: 포항 bbox 0.04° 격자 + 344개 관광지 좌표 + 앵커 3곳(포항역·시외버스터미널·죽도시장)
  → 880m 격자로 중복 제거해 **479 → 311개**로 줄였다 (개발계정 1,000회/일이라 이 절약이 중요하다)
- **고정점 확장**: 정류장 → 경유노선 → 노선별 정차순서 → 새 정류장 → 반복 (최대 5회, 보통 2~3회에 수렴)
- **경유노선 조회는 격자 샘플링** (기본값). 440m 셀마다 대표 정류장 하나만 조회한다.
  > 왜 안전한가: 최종 `stopRoutes` 역인덱스는 이 조회 결과가 아니라 **각 노선의 전체 정차순서**에서 만들어진다. 따라서 샘플링해도 인덱스는 완전하다. 위험은 "노선을 통째로 놓치는" 경우뿐인데 격자가 전역을 덮으므로 실질적으로 어렵다. 확실히 하려면 `--exhaustive`.
- **할당량 대응**: 모든 응답을 `scripts/.cache/`에 저장. 할당량 소진을 감지하면 즉시 중단하고 **정상 종료**(exit 0). 다음 날 다시 실행하면 캐시에서 이어간다.
- **설정 오류는 재시도하지 않는다**: 키 누락 같은 오류를 백오프 재시도하면 311개 시드마다 헛돌아 30분 넘게 낭비한다. `isFatalError`로 즉시 중단.

**상·하행 분리** (`scripts/lib/split-patterns.mjs`) — 3단계:
1. `direction` 필드가 있으면 그걸로 → `confidence: 'high'`
2. 없으면 휴리스틱 두 가지 → `'medium'`
   - **중복 order 탐지**: order 값의 30% 이상이 정확히 2번 등장 = 상·하행이 각자 번호를 매기고 교차 반환됨
   - **접힘점 탐지**: 1..N 단일 번호일 때, 80m 내 "맞은편 정류장"이 5개 연속 나타나는 지점이 종점
3. 둘 다 실패하면 `routable: false` → **라우터가 아예 제외한다**
   > 종점을 관통해 반대편으로 계속 가는 가짜 경로를 보여주느니 버스를 안 보여주는 게 낫다.
   > 수동 보정은 `src/data/transitPatternOverrides.json`에 `{routeId: {splitAtOrder: 34}}`.

`scripts/validate-transit-graph.mjs` — 하드 게이트. 가장 날카로운 검사는 **"연속 정류장 간 5km 초과 점프"** 다. 상·하행이 안 나뉘면 접힘점에서 반드시 큰 점프가 생긴다.

### Phase 2 — 라우팅 코어 (완료, 테스트 72개 통과) ⭐

**철칙: `src/lib/routing/` 전체가 순수 모듈이다. React·DOM·fetch를 import하지 않는다.**

두 가지 이유가 있고 둘 다 중요하다:
1. node 스크립트에서 직접 import해 테스트할 수 있다 (테스트 프레임워크를 설치하지 않은 이유)
2. **이후 코스 자동생성기가 그대로 재사용할 수 있다** — 정해진 관광지 목록에 대해 `planCandidates`를 쌍쌍이 호출하면 된다. 모듈 전역 상태에 의존하면 이게 불가능해진다

| 파일 | 역할 |
|---|---|
| `geo.js` | haversine, 도보 거리·시간, 걷기 속도 프로필, bbox |
| `config.js` | **모든 튜닝값을 한 곳에.** 요금·속도·탐색 범위. `// VERIFY` 표시 주목 |
| `walkProfile.js` | 걷는 속도 결정, GPS 실측값 기반 프로필 제안 |
| `graph.js` | 그래프 하이드레이션, 정류장 검색, 구간 거리 계산 |
| `busTiming.js` | **★ 승차 가능성 판정 + 소요시간 추정 + 실시간 자가보정** |
| `fare.js` | 버스(무료환승 반영)·택시(심야할증) 요금 |
| `cost.js` | **★ 선호도 가중 모델** |
| `plan.js` | 경로 구조 → 시각이 붙은 경로로 변환 |
| `search.js` | **★ 후보 열거** (직통·환승·도보·택시·택시브리지) |
| `pareto.js` | ε-Pareto 필터 |
| `labels.js` | 9종 라벨 배정 및 카드 정렬 |
| `index.js` | 배럴 re-export |

---

## 4. 5가지 문제를 각각 어디서 어떻게 풀었는가

### 문제 1: 못 타는 버스 → `busTiming.js`의 `evaluateBoarding`

```
정류장 도착시각 + BOARD_BUFFER_SECONDS(60초) 이후에 오는 첫 차만 후보.
그보다 이른 차들은 missedCount로 센다.
```

**이건 가중치 조절의 결과가 아니라 구조적 불가능성이다.** 어떤 선호도 설정으로도 못 타는 버스가 추천될 수 없다. UI는 `missedCount > 0`일 때 "3분 뒤 버스는 못 탑니다 · 다음 차 23분 뒤"라고 말하면 된다.

버퍼 60초가 중요하다. 정류장에 "딱 맞춰" 도착하는 계획은 실제로는 놓치는 계획이다.

### 문제 2: 택시 우위 → `cost.js` + `labels.js`의 이중 안전장치

가중치만으로도 이긴다(택시 20,250 vs 버스 21,175, 억제 상태에서도). 하지만 **헤드라인 약속을 가중치에만 맡기면 안 된다** — 튜닝하다가 언제든 뒤집힌다.

그래서 `labels.js`의 `taxiAdvantage()`가 순위와 **무관하게** 판정한다:
```
택시시간 ≤ 0.5 × 최선대중교통시간  AND  추가비용 ≤ 15,000원
```
참이면 generalized cost와 상관없이 `택시가 이득` 카드를 발행한다.

실제 동작 확인: `npm run try:route -- --budget=free`를 해도 순위 1등은 버스지만 택시 카드는 그대로 나온다. 절약 성향을 존중하면서도 선택지는 알려주는 것.

### 문제 3: 중간 하차 → `search.js`의 `collectAlightCandidates`

승차 지점 이후 **모든** 정류장을 하차 후보로 평가한다.

> ### ⚠️ 여기에 조기 종료(pruning)를 넣지 마세요
>
> 작업 중 제가 실제로 이 버그를 만들었습니다. "목적지에서 멀어지기 시작하면 스캔을 끊는다"는 최적화를 넣었는데, **우회 노선은 목적지에서 잠깐 멀어졌다가 다시 가까워집니다.** 남쪽으로 우회했다가 죽도시장으로 돌아오는 105번이 정확히 그랬고, 멀어지는 구간에서 스캔이 끊겨 정작 목적지 정류장을 못 봤습니다.
>
> 결과: 배차 12분 노선 대신 45분 노선을 추천 → **57분** 소요. 제거 후 **38분**.
>
> 전수 스캔 비용은 무시할 만합니다(정류장당 haversine 1회, 전체는 `evalBudget`으로 이미 제한). 회귀 테스트가 `check-routing.mjs`에 있습니다: `★ 우회 구간 너머의 정류장도 하차 후보로 본다`.

### 문제 4: 예쁜 길 → `cost.js`의 `effectiveWalkAversion`

```
실효 도보저항 = max(0.4, walkAversion − scenicRelief × scenicScore)
```
예쁜 길(scenic 0.85)에서 저항이 1.3 → 0.79로 떨어진다. 결과적으로 30분 도보가 25분 대기 버스를 이긴다.

**하한 0.4가 핵심이다.** 이게 없으면 모델이 "무조건 걸어라"로 퇴화한다. 퇴화 방지 테스트 3개가 이걸 지킨다.

> 단, **`scenic.js`는 아직 없다**(Phase 5). 지금은 `scenicScoreFor`가 항상 0을 반환한다. 훅은 `plan.js`의 `materializePlan(structure, ctx)` ctx에 이미 뚫려 있다.

### 문제 5: 다양한 선택지 → `pareto.js` + `labels.js`

ε-Pareto로 근사 중복을 접은 뒤 9종 라벨을 배정한다:
`추천` / `가장 빠름` / `가장 저렴` / `덜 걷기` / `바로 출발` / `예쁜 길 산책` / `택시가 이득` / `환승 없이` / `확실한 길`

> ### ⚠️ ε-지배 판정에서 헷갈리기 쉬운 지점
>
> **개선 여부는 원값으로 판정하고, epsilon은 "얼마나 나빠도 봐줄지"에만 씁니다.**
>
> 처음에 개선 판정에도 epsilon을 요구했더니(= "epsilon보다 더 나아야 지배") 1분 빠르고 100원 비싼 두 경로가 서로 지배하지 못해 **둘 다 살아남았습니다** — 근사 중복을 없애려던 목적과 정반대입니다.
>
> 또 epsilon을 쓰면 A가 B를, B가 A를 **동시에** 지배하는 상황이 생깁니다. 단순 `filter`로 처리하면 **둘 다 사라집니다.** 그래서 먼저 사전식 정렬을 하고 "앞선 경로만 뒤를 지배할 수 있다"는 규칙을 뒀습니다. 테스트: `서로 조금씩 나은 근사 중복에서 한쪽만 남는다 (양쪽 소멸 금지)`.

---

## 5. 가중치 숫자와 근거

`cost.js`:

| 걷기 선호 | walkAversion | 구간 최대 도보 | 총 도보 상한 | 환승 페널티 |
|---|---|---|---|---|
| 많이 걷기 `high` | 0.8 | 45분 | 90분 | 4분 |
| 적당히 `moderate` | 1.3 | 25분 | 50분 | 6분 |
| 최소 걷기 `low` | 2.2 | 12분 | 25분 | 10분 |

| 예산 | 시간가치(원/분) | 요금배수 |
|---|---|---|
| 최대한 절약 `free` | 60 | 2.5 |
| 합리적 `low` | 150 | 1.0 |
| 상관없음 `any` | 400 | 0.5 |

- `taxiAllowance`: 허용 1.0 / 미허용 **3.0** (금지가 아니라 억제 — 카드는 나온다)
- `waitPenalty` 1.5 (대기 1분은 이동 1분보다 괴롭다)
- `scenicRelief` 0.6, 도보저항 하한 0.4

**이 숫자를 바꾸면 `npm run check:routing`이 잡아냅니다.** 4가지 실패사례와 퇴화 방지 3개가 픽스처로 박혀 있어서, 튜닝하다가 하나가 뒤집히면 바로 실패합니다.

---

## 6. 실행 방법

```bash
npm install

npm run check:routing        # 테스트 72개 (API 키 불필요)
npm run try:route            # 터미널에서 경로 추천 확인
npm run try:route -- --taxi              # 택시 허용 → 순위 뒤집힘
npm run try:route -- --budget=free       # 절약 성향
npm run try:route -- --walk=slow         # 느린 걸음
npm run try:route -- --walk-pref=low     # 최소 걷기
npm run try:route -- --at=14:30          # 출발 시각
npm run try:route -- --debug             # 비용 내역 상세

# 노선망 크롤링 (TAGO API 키 필요, 미실행 상태)
$env:TAGO_API_KEY='발급받은키'          # PowerShell
npm run build:transit-graph              # 수 시간 소요, 중단돼도 재실행하면 이어감
npm run validate:transit-graph
```

`try-route.mjs`는 `public/data/pohang-transit-graph.json`이 있으면 실제 노선망을, 없으면 **데모 노선망**을 쓴다. 데모는 사용자가 지적한 문제 상황(우회 노선 105번 12분 배차 vs 직선 노선 900번 45분 배차)을 그대로 재현해 놨다.

### 현재 출력 예시

```
1. [추천] [가장 저렴]
   38분 · 10:37 도착 · 1,500원 · 도보 475m · 확신도 ◐
  🚶 도보 2분 (122m) 포항역 정류장까지
  ⏳ 포항역에서 12분 대기 (배차 기준)
  🚌 105번 포항역 → 죽도시장 (10정거장, 19분 ·예상)
  🚶 도보 5분 (353m) 목적지까지

2. [가장 빠름] [덜 걷기] [바로 출발] [택시가 이득] [확실한 길]
   6분 · 10:06 도착 · 5,700원 · 도보 0m · 확신도 ●
   💡 버스 38분 vs 택시 6분 — 4,200원 더 내고 32분 절약
  🚕 택시 6분 (3.2km, 5,700원)
```

---

## 7. ⚠️ 아직 검증되지 않은 값들 (데모 전 반드시 확인)

전부 `src/lib/routing/config.js`에 `// VERIFY` 주석과 함께 격리해 뒀다. **이 파일 하나만 리뷰하면 된다.**

| 값 | 현재 | 확인처 |
|---|---|---|
| 포항 시내버스 성인 카드요금 | 1,500원 | 포항시청 교통행정과 고시 |
| 무료환승 정책 | 1회 / 30분 | 동일 |
| 경북 중형택시 기본요금 | 4,800원 / 2km | 경상북도 택시 운임·요율 고시 (최근 개정됨) |
| 택시 거리요금 | 132m당 100원 | 동일 |
| 버스 순항속도 | 22km/h (도심) | `scripts/probe-arrivals.mjs` 미작성 — Phase 4에서 실측 |

**택시 요율이 특히 중요하다.** "택시가 이득" 카드가 사용자에게 구체적 금액을 약속하는 근거다.

---

## 8. 가장 큰 리스크: 차내 소요시간이 존재하지 않는다

**TAGO는 차내 소요시간도, 시간표도 주지 않는다.** 주는 것은 배차간격과 실시간 도착 카운트다운뿐이다.

그래서 승차 시간은 추정한다:
```
소요초 = 거리 / 속도 + 정류장수 × 정차시간(20초)
```

완화책 3가지:
1. **실시간 자가보정** (`calibrationSampleFromArrival`) — 도착정보의 `remainingStops`와 그래프의 `cumMeters`로 실제 속도를 역산한다. 검색할 때마다 모델이 조용히 정확해진다. **Phase 4에서 배선 필요.**
2. **현실 대조표** — `validate-transit-graph.mjs`의 `REFERENCE_TRIPS`에 6개 구간이 비어 있다. 카카오맵 길찾기로 한 번 채워 넣으면 영구 회귀 검사가 된다. (직통은 노선번호 일치, 시간은 ±25%)
3. **UI에서의 정직함** — 항상 "예상", 항상 확신도 표시. **분 단위로 반올림하고 초는 절대 표시하지 말 것.** 거짓 정밀도는 신뢰를 깎는다.

---

## 9. ⚠️ 환경 문제 (코드 문제 아님, 미해결)

**`D:\PARA` 안에서 node.exe가 파일을 삭제하려 하면 프로세스가 강제 종료된다.**

측정 결과:
- C: 드라이브에서는 정상 삭제됨. `D:\PARA` 안에서만 발생
- **예외도 exit 핸들러도 실행되지 않는다** = 외부에서 프로세스를 죽이는 것
- Git Bash의 `rm`은 정상 → node.exe만 대상
- Windows Defender의 Controlled Folder Access는 꺼져 있어 원인이 아님
- 다른 백신이나 동기화 클라이언트(OneDrive 등)가 `D:\PARA`를 감시하는지 확인 필요

**영향과 대처:**

| 영향 | 대처 |
|---|---|
| `dist/`가 있으면 `npm run build` 실패 (vite가 기존 출력을 지우려다 죽음) | 빌드 전 Git Bash에서 `rm -rf dist`. **Vercel은 클라우드 빌드라 배포는 영향 없음** |
| 크롤 스크립트가 저장 단계에서 죽을 수 있었음 | `build-transit-graph.mjs`는 `copyFile+unlink` 대신 **`rename`** 을 쓰도록 작성했다 (원자적이라 더 안전하기도 하다) |
| **`scripts/sync-tour-data.mjs`에 같은 패턴이 남아 있음** (`replaceAfterSuccess`의 `unlink`) | **미수정.** 실행하면 마지막 저장에서 죽을 수 있다. `rename`으로 바꾸면 된다 |

`node -e "require('fs').rmSync(...)"` 같은 우회는 **불가능하다** — 죽는 주체가 node 자신이다.

---

## 10. 다음에 할 일

### 즉시: 노선망 크롤링 (Phase 1 실행)

TAGO API 키가 필요하다. 개발계정은 1,000회/일이고 전체 크롤에 약 1,000~1,500회가 필요하므로 **1~2일에 걸쳐 나눠 돌면 된다**(캐시가 이어준다). 운영계정 상향을 신청해두면 한 번에 끝난다 — **승인에 시간이 걸리므로 지금 신청하는 게 좋다.**

크롤 후 반드시 `npm run validate:transit-graph`. 특히 `low` confidence 패턴 수를 확인하고, 많으면 `transitPatternOverrides.json`으로 수동 보정한다.

### Phase 3 — UI (다음 큰 덩어리)

**`MapView.jsx`를 확장하지 말고 새 페이지를 만들 것.** 977줄에 죽은 코드가 섞여 있어 상속하면 손해다. `KakaoMap`만 재사용한다.

- `src/pages/RoutePlanner.jsx` → 라우트 `/route`. URL에 상태 보존: `/route?from=...&to=...&at=...`
- `src/pages/RouteDetail.jsx` → `/route/plan/:index`
- `src/components/route/` — `RouteOptionCard`(비율 모드 스트립이 핵심 — 회색 도보·빗금 대기·파랑 버스·주황 택시), `RouteLegList`, `PlaceSearchField` 등
- `src/state/PreferencesProvider.jsx` — localStorage(`ddubeok.preferences.v1`) + Context. 새로고침 내구성과 라우트 간 반응성 둘 다 필요해서 둘 다 쓴다
- `src/hooks/useGeolocation.js` — **비보안 오리진 주의**: 폰으로 LAN `http://192.168.x.x` 접속 시 조용히 실패한다. 데모 준비 중 반드시 물린다. 실패 시 포항역 폴백 + 명시적 안내
- **`KakaoMap` 확장**: `polylineRef`(단일) → `polylinesRef`(배열), 새 prop `paths`(구간별 스타일), `fitBounds`. 기존 `polylineCoordinates`는 그대로 동작하게 유지할 것 (`MapView.jsx:689`가 쓴다)
- `BottomNav`는 **4탭 유지**. 진입점은 POIDetail의 "길찾기" 버튼(의도가 가장 강함), MapView 검색행, Home CTA 아래

색상은 새로 정할 필요 없다. `src/index.css:3-29`의 토큰이 그대로 맞는다 — 도보 `--text-light`, 버스 `--primary-color`, 택시 `--secondary-color`.

### Phase 4 — 실시간

`src/lib/routing/realtimeClient.js` (라우팅 폴더에서 `fetch`를 쓰는 **유일한** 파일). 검색당 **8회 이하**로 제한 — 각 경로의 첫 버스 승차 정류장만, `routeId` 없이 호출하면 한 번에 그 정류장의 전 노선이 온다.

`supplementaryApis.js:63`의 `loadBusArrivals`가 캐시 없는 `fetchJson`을 쓰는 건 **의도적이다. 건드리지 말 것** — `POIDetail`의 수동 새로고침 의미가 깨진다.

`search.js`의 `refineWithRealtime(plans, arrivalsByStopId, ctx)`가 이미 준비돼 있다. 구조는 그대로 두고 시간만 다시 계산한다.

### Phase 5 — 경관·슬랙·택시브리지

- `scripts/build-scenic-paths.mjs` — 두루누비 `gpxUrl` 7개에서 해파랑길 폴리라인 추출
- `src/lib/routing/scenic.js` — 250m 격자. 해파랑길 근접 0.40 + 관광지 밀도 0.20 + 자연/문화 태그 0.20 + 먹거리·쇼핑 0.15 − 공단 페널티 0.25
  > 해안선 근접도를 **별도 신호로 넣지 말 것.** 포항에서는 해파랑길 GPX가 곧 해안선이라 이중계산이 된다
- `src/data/scenicOverrides.json` — 자동값 **위에** 병합, 오버라이드 항상 승
- `src/lib/routing/slack.js` — 대기 8분 이상 구간에 제안 3종(한 정거장 더 걸어가기 / 근처 구경 / 늦게 출발하기)
  > **순위에는 절대 반영하지 말 것.** 대기를 할인하면 "구경거리 많은 1시간 대기"가 직통 버스를 이기는 잘못된 결과가 나온다. 표현 레이어로만
- `walkBarriers.json` — 형산강·포스코 단지는 하드 장벽이라 직선거리 × 1.35가 2~3배 어긋난다

### Phase 6 — 통합

- `Conditions.jsx:28` — `navigate('/courses')` 직전에 답변을 저장한다. **이동 대상은 `/courses` 그대로 유지** (코스 플로우는 건드리지 않는다). 한국어 라벨 → enum 매핑 필요 (`'많이 걷기'→'high'`)
  > 어휘 불일치 주의: 마법사는 `최소 걷기`, `courses.js`는 `조금 걷기`
- `TravelStyle.jsx` — "걷는 속도" 섹션 추가. **저장 버튼(:33)이 현재 no-op**이니 함께 배선
- `MapView.jsx`의 `TODO(mock)` 가짜 비교기를 실제 비교기로 교체
- **공짜 부산물**: 뚜벅이 접근성 등급을 예약 필드 `accessDesc`/`accessibilityRating`에 산출. `MapView.jsx:812-818`이 이미 발자국 아이콘으로 렌더하는데 값이 항상 0이라 전부 2로 기본값 처리되고 있다. 기획서 7.1 표가 그대로 채워진다

---

## 11. 데이터로 불가능한 것 (흉내내지 말고 명시할 것)

- **실제 버스 노선 형상** — TAGO에 shape이 없다. 정류장 좌표를 잇는 직선이라 곡선 도로에서 각진다. 지도 범례에 "실제 노선과 다를 수 있어요" 한 줄 넣을 것
- **진짜 시간표** — 배차간격 + 실시간 카운트다운뿐
- **교통량 반영 택시 ETA** — 32km/h 고정 가정
- **저상버스 계획** — `vehicleType`은 지금 접근 중인 차량만 설명하지 노선 속성이 아니다
- **분위기 칩 매칭** — ⚠️ **데이터에 vibe 태그가 전혀 없다.** `tags`는 12개 카테고리명뿐(`자연관광` 42건, `문화관광` 44건 등). Conditions의 바다/시장/야경/골목/힐링/사진 칩과 매칭할 필드가 없다. 라우팅에서 빼거나 약한 경관 가중 넛지로 축소할 것(바다→해파랑길 근접 가산, 골목/시장→먹거리·쇼핑 밀도 가산). **없는 능력을 있는 것처럼 암시하지 말 것**
- **타 시군** — `cityCode='37010'` 고정이라 경주 방면이 없다. 344개 관광지 중 위도 35.85대 10~20곳은 정류장이 아예 없을 수 있다. 이 경우 빈 결과 대신 도보+택시 + "이 지역은 버스 정보가 없습니다"를 명시적으로 반환할 것

---

## 12. 변경/추가된 파일 목록

**수정:**
```
server/supplementary-api.mjs      direction 필드 추가
src/components/KakaoMap.jsx       props 기본값
src/pages/MapView.jsx             undefined 호출 제거, TODO(mock) 표시
package.json                      스크립트 5개 추가
.gitignore                        scripts/.cache/, scripts/out/
```

**신규:**
```
src/lib/routing/                  라우팅 코어 11개 모듈 (순수)
src/data/transitPatternOverrides.json   수동 방향보정 (현재 비어 있음)
scripts/build-transit-graph.mjs   노선망 크롤링
scripts/validate-transit-graph.mjs  그래프 검증
scripts/lib/split-patterns.mjs    상·하행 분리
scripts/check-routing.mjs         테스트 72개
scripts/try-route.mjs             터미널 데모
history.md                        이 문서
```

**아직 없는 파일** (계획서에는 있지만 미작성): `scenic.js`, `slack.js`, `realtimeClient.js`, `walkBarriers.json`, `scenicOverrides.json`, `probe-arrivals.mjs`, 그리고 UI 일체.

---

## 13. 이어받는 사람에게

1. **`npm run check:routing`을 먼저 돌려보세요.** 72개가 통과하면 코어는 멀쩡합니다. 가중치를 만질 때마다 다시 돌리세요 — 4가지 실패사례가 픽스처로 박혀 있어서 뭘 깨뜨렸는지 바로 알려줍니다.
2. **`npm run try:route`로 눈으로 확인하세요.** 숫자만 보면 안 보이는 이상함이 출력에서는 보입니다. 실제로 이 방법으로 제가 만든 버그를 잡았습니다.
3. **`config.js`의 `// VERIFY` 값들을 먼저 확인해 주세요.** 특히 택시 요율. 사용자에게 금액을 약속하는 근거입니다.
4. **`search.js`의 전수 스캔에 최적화를 넣지 마세요.** 왜 안 되는지는 §4 문제 3에 적어 뒀습니다.
5. 코어는 순수 모듈이라는 규칙을 지켜 주세요. `fetch`는 `realtimeClient.js`에만.

> https://claude.ai/code/artifact/7b431db2-d666-4b04-af8f-a7fd6e5a6c76

---

## 14. 2026-07-30 추가 작업 — Phase 3 화면(UI) 구현

> 작성 2026-07-30 · 작업자 Claude (Sonnet 5) · §0~13은 전날(2026-07-29) 작성된 원본이라 손대지 않았다. 이 섹션이 그 다음 작업 기록이다.

### 14.0 세 줄 요약

- **한 일**: `plan.md` Phase 3(길찾기 화면)를 전부 구현했다. `/route`(길찾기 입력·결과 목록), `/route/plan/:index`(경로 상세)가 실제로 동작한다. 여기에 더해 Phase 6의 두 가지("공짜 부산물" 접근성 등급, MapView의 가짜 비교기)도 같이 끝냈다.
- **아직 안 한 일**: Phase 1(노선망 크롤링, TAGO 키 없음), Phase 4(실시간), Phase 5(경관·슬랙). 새로 조사된 API 후보 4종(무장애여행/오디오가이드/집중률예측/반려동물)은 로컬에 API 키가 없어 라이브 검증을 못 해 전부 보류했다.
- **바로 확인하는 법**: `npm run check:routing`(76개 통과) 후 `npm run dev` → `/route`에서 "포항역"→"죽도시장" 검색. 카카오맵 JS 키가 로컬에 없어 지도 자체는 "키가 설정되지 않았습니다" 메시지만 뜨지만, 검색·카드·구간 목록은 전부 실제로 계산된 값으로 동작한다.

### 14.1 왜 이 순서로 했는가

사용자가 "TODO.md/plan.md에서 만들려는 알고리즘을 구현해달라"고 요청했다. Phase 1(크롤링)은 TAGO 키가 없어 물리적으로 불가능하고, Phase 4·5는 Phase 3(화면) 없이는 눈으로 검증할 방법이 없다. 그래서 **Phase 3을 먼저, 전체를 관통해서** 만들었다 — plan.md 자신이 "Phase 3 ⭐ 공모전 스크린샷이 나오는 단계"라고 표시한 이유이기도 하다. 데모 노선망(`src/lib/routing/demoGraph.js`)만으로 화면 전체가 완결되게 만들어서, 나중에 진짜 그래프가 생겨도 **화면 코드는 한 줄도 안 고쳐도 된다** — 그래프 로더가 알아서 전환한다(§14.3 참고).

### 14.2 새로 만든 파일

```
src/lib/routing/demoGraph.js       scripts/try-route.mjs의 데모 노선망을 뽑아낸 것 (터미널·브라우저 공유)
src/lib/routing/accessibility.js   뚜벅이 접근성 등급 계산 (plan.md Phase 6 표 그대로 구현)
src/lib/routeFormat.js             formatDuration/formatClock/formatKrw 등 화면 표시 포맷터 (routing 밖, UI 전용)
src/services/transitGraph.js       그래프 fetch + 데모 대체 + 세션 캐시 (fetch를 쓰므로 routing 폴더 밖에 둠)
src/state/PreferencesProvider.jsx  걷기·예산·택시·걸음속도 선호도. localStorage + Context 동시 사용
src/hooks/useGeolocation.js        현재 위치, 비보안 오리진/거부 시 포항역 폴백 + 안내 문구
src/components/route/RouteOptionCard.jsx
src/components/route/RouteLegList.jsx
src/components/route/PlaceSearchField.jsx
src/components/route/WalkSpeedSetting.jsx
src/components/route/ConfidenceBadge.jsx
src/components/route/FarePill.jsx
src/components/route/route.css     위 6개 컴포넌트 공용 스타일. index.css 토큰 계승 + 도보/대기/버스/택시 의미색 추가
src/pages/RoutePlanner.jsx / .css  /route — 출발/도착 검색, 시각, 선호도 패널, 지도 미리보기, 결과 카드 목록
src/pages/RouteDetail.jsx / .css   /route/plan/:index — 경로 상세 지도(구간별 색상 폴리라인) + 구간 목록
```

### 14.3 핵심 설계 결정

**그래프 로딩은 URL이 곧 질의라는 원칙을 따른다.** `/route`도 `/route/plan/:index`도 각자 독립적으로 `from`/`to`/`at` 쿼리파라미터를 읽어 **똑같이 `planCandidates`를 다시 계산**한다. 카드 배열을 페이지 간에 들고 다니지 않는다 — `planCandidates`가 수 ms짜리 순수 함수라 재계산 비용이 무시할 만하고, 이렇게 해야 URL 하나로 새로고침·공유가 완전하게 보장된다(history.md 원본이 이미 이 설계를 의도했었다 — `/route?from=<spotId|lat,lng>&to=...&at=...`).

**`from`/`to` 인코딩**: 관광지면 `spotId`(예: `locgo-6bd415...`)를, 임의 좌표(카카오 장소검색 결과·현재 위치)면 `lat,lng` 문자열을 쓴다. 후자는 이름이 URL에 없으니 `fromName`/`toName`을 별도로 붙인다. 디코딩 시 `loadTourSpots()`로 받은 관광지 목록에서 `spotId`를 되찾는다 — 그래서 두 페이지 다 마운트 시 `loadTourSpots()`를 한 번씩 부르는데, `services/tourSpots.js`가 이미 싱글턴 캐시라 실제 네트워크 요청은 한 번만 나간다.

**그래프 전환은 화면이 몰라도 된다.** `src/services/transitGraph.js`의 `loadTransitGraph()`가 `/data/pohang-transit-graph.json`을 먼저 시도하고 실패(아직 크롤링 전)하면 `demoGraph.js`로 넘어간다. RoutePlanner/RouteDetail은 그냥 `loadTransitGraph()`를 부를 뿐이라, **Phase 1이 끝나서 그 JSON 파일이 생기는 순간 화면은 자동으로 실그래프를 쓴다.** `graphState.isDemo`만 체크해서 "데모 노선망으로 안내 중" 배너를 띄운다.

**Phase 4(실시간)는 일부러 안 건드렸다.** RouteDetail에 "새로고침" 버튼을 넣을까 하다가 뺐다 — 지금 다시 계산해도 `departAtSeconds`가 URL의 고정값이라 숫자가 똑같이 나온다. 아무것도 안 하는 버튼을 만드는 건 이 프로젝트의 "정직함" 원칙에 어긋난다. Phase 4에서 `refineWithRealtime`을 배선한 다음에 진짜 새로고침 버튼을 넣을 것.

### 14.4 Phase 6에서 같이 끝낸 것

**`src/lib/routing/accessibility.js` (신규)** — plan.md Phase 6 표(최근접 정류장 ≤300m & 배차 ≤20분 → 추천(3), ≤600m 또는 배차 ≤40분 → 조건부(2), ≤1200m → 택시 필요(1), 그 외 → 비추천(0))를 그대로 구현했다. `findStopsNear` + `patternsThroughStop` + `getRoute(...).intervalMinutes`만으로 계산되고, 그래프만 있으면 되므로 데모 그래프로도 이미 실값이 나온다. `MapView.jsx`의 발자국 아이콘이 이제 하드코딩된 `2` 대신 이 값을 쓴다 — **등급을 아직 못 구했으면(그래프 로딩 중) 중간값을 보여주지 않고 전부 비활성 표시한다.** 로딩 중이라고 임의의 "2"를 보여주면 그 자체가 거짓 정보이기 때문이다.

> ⚠️ 테스트에서 주의할 점: `findStopsNear`의 반경 필터는 **직선거리** 기준이지만, 반환되는 `walkMeters`는 `DETOUR_FACTOR`(1.35)가 곱해진 값이다. 그래서 "직선 900m"로 테스트 픽스처를 짜면 도보환산 1215m가 되어 `taxiNeeded`(1200m) 버킷을 벗어나 버린다. `scripts/check-routing.mjs`의 접근성 테스트는 이 함정 때문에 직선 700m(도보환산 ~950m)로 다시 잡았다 — 새 임계값 테스트를 짤 때 이 배율을 꼭 감안할 것.

**`MapView.jsx`의 `TODO(mock)` 제거** — 코스 화면에서 이전 스팟→다음 스팟 구간마다 `planCandidates`를 실제로 돌려서 택시 플랜과(있으면) 대중교통 플랜을 비교한다. 예전엔 모든 구간에서 "15분/8,000원 vs 30분/1,500원, 6,500원 절약"이 고정으로 나왔다. 이제는:
- 실제 두 플랜이 다 나오면 실제 숫자로 막대와 절약 문구를 그린다(택시가 더 빠른 경우와 버스가 더 싼 경우 둘 다 처리 — 예전 목업은 항상 "버스가 이득"만 가정했었다).
- 데모 그래프 커버리지가 좁아서 둘 다 안 나오는 구간이면 **비교 블록 자체를 렌더링하지 않는다.** 가짜 숫자를 채우는 것보다 안 보여주는 게 이 프로젝트 방향과 맞다.

### 14.5 실제로 만든 버그 — KakaoMap 무한 렌더 루프

Playwright로 `/map`에서 코스를 선택했더니 콘솔에 "Maximum update depth exceeded"가 수백 줄 찍혔다. 원인:

1. `KakaoMap`에 `paths`/`fitBounds`를 추가하면서 기본값을 `paths = []`처럼 함수 파라미터 리터럴로 줬다. **JS 기본 파라미터는 인자가 없을 때마다 새 배열을 만든다** — `MapView.jsx`는 `paths`를 아예 안 넘기므로 매 렌더 새 참조가 생겼다.
2. `resolvedPaths`(`paths`+`polylineCoordinates`를 합치는 useMemo)가 그 참조를 deps로 쓰다 보니 매 렌더 재계산됐고, 그 결과를 deps로 쓰는 폴리라인 그리기 `useEffect`도 매 렌더 재실행됐다.
3. 공교롭게 `MapView.jsx`의 `polylineCoords`(코스 폴리라인 좌표)도 원래부터 `useMemo` 없이 매 렌더 새로 `.map()`을 돌리고 있었다 — 코스 화면에서는 이 배열이 비어있지 않다.
4. `KakaoMap`은 카카오 지도의 네이티브 `idle` 이벤트에 `setMapRevision`을 걸어 마커를 다시 그린다. 폴리라인을 매 렌더 다시 그리는 것과 이 `idle` 리스너가 맞물려 재렌더 → 폴리라인 재작성 → `idle` 재발생 → 재렌더 … 로 무한 루프가 됐다.

**고친 방법**: `KakaoMap.jsx`에 모듈 스코프 `const EMPTY_ARRAY = []`를 만들어 `markers`/`polylineCoordinates`/`paths` 기본값으로 쓰고, `MapView.jsx`의 `polylineCoords`를 `useMemo(() => ..., [courseSteps])`로 감쌌다.

**교훈(다음에 이 컴포넌트를 건드릴 사람에게)**: `KakaoMap`에 배열/객체 prop을 넘기는 모든 호출부는 **반드시 안정된 참조**(모듈 상수 또는 `useMemo`)를 써야 한다. RoutePlanner/RouteDetail은 처음부터 `useMemo`로 짰지만(`mapMarkers`, `fitBounds`, `mapPaths`), 기존 `MapView.jsx`는 그 규칙이 없던 시절 코드라 이번에 같이 고쳤다. 이 버그는 `npm run check:routing`으로는 절대 못 잡는다 — 순수 함수 테스트라 React 렌더 루프와는 무관하기 때문이다. **UI를 고칠 때는 반드시 브라우저(또는 Playwright)로 실제 인터랙션까지 해봐야 한다.**

### 14.6 검증 방법과 결과

- `npm run check:routing` — 76개 통과(기존 72개 + 접근성 등급 4개 신규).
- `npm run build` — 통과. 번들 803KB(gzip 203KB) 경고는 코드분할 미적용 때문이며 기존부터 있던 상태, 이번에 악화시키지 않았다(직전 빌드와 거의 같은 크기).
- Playwright로 실제 브라우저 검증(로컬 dev 서버, 카카오/KTO API 키 없는 상태):
  - `/route`에서 "포항역"→"죽도시장" 검색 → 카드 1장(택시, 11분·7,600원) 정상 표시 → 클릭 시 `/route/plan/0?from=...&to=...&at=...`로 이동 → 지도(키 없어 에러 배너)+구간 목록 정상.
  - 카드가 1장만 나온 이유: 두 스팟의 실좌표가 데모 그래프의 정류장 14개 커버리지 밖이라 대중교통 후보가 안 나오고 도보(한도 초과로 제외 또는 미표시)·택시만 남았기 때문으로 보인다 — **엔진 버그가 아니라 데모 그래프의 좁은 커버리지 때문**이다. 실그래프가 들어오면(Phase 1) 카드 수가 늘어날 것으로 예상한다. 팀원이 이걸 "버그 아닌가?"로 헷갈릴 수 있어 기록해 둔다.
  - `/map`에서 코스 선택 → 무한 루프 없음(§14.5의 수정 반영 후) → 접근성 등급·비교 블록 모두 "데이터 있으면 표시, 없으면 조용히 생략"으로 동작.
  - 남은 콘솔 에러는 전부 500/404/502 — `.env`에 `KAKAO_REST_API_KEY`/`KTO_TOUR_API_KEY`가 로컬에 없어서 발생하는 예상된 실패이고, 정적 JSON 폴백(`loadTourSpots`)은 정상 동작했다.

### 14.7 다음 사람이 바로 이어받을 수 있는 지점

- **Phase 1이 끝나면**: `public/data/pohang-transit-graph.json`만 생기면 된다. `src/services/transitGraph.js`도 `src/lib/routing/accessibility.js`도 코드 수정 없이 실그래프를 쓰게 된다.
- **Phase 4(실시간)**: `src/lib/routing/realtimeClient.js`를 새로 만들고 `RouteDetail.jsx`에서 호출해 `search.js`의 `refineWithRealtime`에 넘기면 된다. 그 다음에야 "새로고침" 버튼을 정당하게 추가할 수 있다(§14.3 참고).
- **Conditions/TravelStyle과 `/route`의 선호도가 아직 분리돼 있다.** `/route`는 이번에 만든 `PreferencesProvider`를 쓰고, 코스 마법사(`Conditions.jsx`)는 여전히 답변을 저장하지 않는 상태(원본 §6 Phase 6 항목, 아직 미착수)다. 나중에 둘을 하나의 선호도로 합칠지, 용도가 다르니 분리 유지할지는 기획 판단이 필요하다.
- 전체 남은 작업 목록은 `TODO.md`에 최신 상태로 정리해 뒀다 — 특히 상단 "⛔ 지금 API 키가 없어서 보류된 것" 섹션에 이번에 조사한 API 후보 4종(무장애여행/오디오가이드/집중률예측/반려동물)의 보류 사유를 정리해 뒀다.

---

## 15. 2026-08-05 추가 작업 — 실노선망 전환 완료

- 원격 `main` 최신 변경을 `yuykim-algorithm`에 병합했으며, 반대 방향의 `main` 반영은 아직 하지 않았다.
- `.env`의 관광공사·TAGO·카카오 키를 실제 호출로 검증했다. 카카오 REST 장소검색만 HTTP 200에서 0건을 반환해 추가 확인이 필요하다.
- TAGO 실데이터로 정류장 2,006개·노선 196개·패턴 329개의 `public/data/pohang-transit-graph.json`을 생성했다.
- 그래프 보고서는 `complete=true`, `failures=[]`이며 그래프 검증, 라우팅 테스트 76개, 프로덕션 빌드가 통과했다.
- 병합 판단, API별 결과, 그래프 경고 해석, 실행 명령과 다음 우선순위는 문서 맨 위의 **최신 인수인계**에 상세히 기록했다. 다음 AI는 그 섹션부터 읽고 P0 작업을 이어갈 것.

---

## 16. 2026-09-10 추가 작업 — 두루누비 해파랑길 보행 특징 연결

- `많이 걷기`에서만 한국관광공사 Durunubi API와 포항 해파랑길 GPX를 실시간 조회해 실제 보행선과의 겹침 비율을 계산한다.
- 기본 길찾기를 먼저 표시한 뒤 비동기로 보정하므로 두루누비 장애·지연·호출 제한이 길찾기 실패로 이어지지 않는다.
- 같은 검색·같은 geometry의 진행 중 요청과 결과는 페이지 메모리에서만 재사용하고, 새 출발지·도착지에서는 폐기한다. 원본 GPX와 응답은 영구 저장하지 않는다.
- 실제 API에서 포항 코스 6개·GPX 6개를 읽고 동일 표본의 겹침 비율 1.0을 확인했다. 라우팅 테스트 109개, 린트, 프로덕션 빌드가 통과했다.
- 후속 화면 검증에서 한도를 넘는 전체 도보 기준선이 `가장 저렴`·`예쁜 길 산책` 카드로 노출되는 문제를 확인했다. 한도 내 후보가 있으면 초과 후보를 제외하고, 모두 초과하면 장거리 전체 도보 대신 최소 도보 버스 하나만 남기며, 경관 라벨은 `많이 걷기`에만 붙도록 수정했다. 관련 테스트를 포함해 110개와 전역 18,720회 비교가 통과했다.

---
