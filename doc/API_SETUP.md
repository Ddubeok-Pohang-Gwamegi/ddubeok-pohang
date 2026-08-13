# API 연결·Vercel 배포 안내

이 프로젝트는 관광공사 API를 먼저 호출하고, 호출이 실패하면 저장소의 JSON 데이터를 사용합니다. 카카오맵은 각 팀원이 발급받은 JavaScript 키로 실행합니다.

## 팀 운영 원칙

- GitHub 조직 저장소에서 코드를 공동 관리합니다.
- GitHub와 Vercel의 Git 자동 배포는 연결하지 않습니다.
- 각 팀원이 자기 Vercel 계정에 별도 프로젝트를 만들고 Vercel CLI로 배포합니다.
- 인증키는 각자 자기 Vercel 프로젝트의 Environment Variables에만 등록합니다.
- `.env.local`을 만들거나 로컬 서버를 실행하는 과정은 현재 팀 배포 절차에 포함하지 않습니다.
- API 키를 GitHub, 문서, 메신저, 캡처 이미지에 올리지 않습니다.

## 팀원별 최초 배포 순서

### 1. 최신 코드 받기

```powershell
git pull origin main
```

### 2. Vercel CLI 로그인

```powershell
npm install --global vercel
vercel login
```

PowerShell에서 `vercel` 명령을 찾지 못하면 다음 형식을 사용합니다.

```powershell
& "$env:APPDATA\npm\vercel.cmd" login
```

### 3. 개인 Vercel 프로젝트 생성·연결

```powershell
& "$env:APPDATA\npm\vercel.cmd" link --yes --project ddubeok-pohang-본인이니셜
```

프로젝트명은 영문 소문자·숫자·마침표·밑줄·하이픈만 사용합니다. 연결 정보는 Git에 올라가지 않는 `.vercel/`에 저장됩니다.

### 4. 최초 배포로 고정 도메인 확인

```powershell
& "$env:APPDATA\npm\vercel.cmd" --prod
```

출력에서 `Aliased`로 표시되는 `https://...vercel.app` 주소를 확인합니다. `Inspect` 주소나 배포마다 달라지는 긴 주소가 아니라 고정 Alias 주소를 사용합니다.

### 5. 카카오 JavaScript SDK 도메인 등록

카카오 개발자 콘솔에서 본인 앱의 JavaScript SDK 도메인에 위 고정 Alias 주소를 등록합니다.

```text
https://본인프로젝트명.vercel.app
```

`/map` 같은 경로는 붙이지 않습니다.

### 6. Vercel 환경변수 등록

Vercel 프로젝트의 `Settings → Environment Variables`에 각자 발급받은 값을 등록합니다.

```text
KTO_TOUR_API_KEY
VITE_KAKAO_MAP_APP_KEY
KAKAO_REST_API_KEY
```

TAGO 버스 API에 별도 인증키를 사용해야 하는 경우에만 `TAGO_API_KEY`를 추가합니다. 현재 검증에서는 `KTO_TOUR_API_KEY`에 등록한 공공데이터포털 키로 TAGO 호출도 정상 처리됐으며, 코드도 `TAGO_API_KEY`가 없으면 해당 키를 사용합니다.

- 환경은 `Production and Preview`로 설정합니다.
- Branch는 지정하지 않습니다.
- 관광공사 키는 Sensitive를 켭니다.
- 카카오맵에는 REST API 키가 아니라 JavaScript 키를 사용합니다.
- 카카오 JavaScript 키는 브라우저에서 사용되므로 등록 도메인 제한이 필수입니다.
- `KAKAO_REST_API_KEY`에는 카카오 REST API 키를 넣고 Sensitive를 켭니다.

### 7. 환경변수를 적용해 최종 재배포

```powershell
& "$env:APPDATA\npm\vercel.cmd" --prod
```

## 이후 코드 갱신 순서

```powershell
git pull origin main
& "$env:APPDATA\npm\vercel.cmd" --prod
```

환경변수를 바꾼 경우에도 다시 프로덕션 배포해야 적용됩니다.

## 데이터 동작 방식

- 기본: `/api/tour-spots`이 `LocgoHubTarService1`과 `KorService2`를 함께 호출해 중복·종료 행사·여행코스를 정리한 344건을 반환합니다.
- 상세: `/api/tour-spot-detail`이 KorService2 상세 ID가 있는 장소의 설명·운영정보·이미지를 불러옵니다.
- 실패 시: `public/data/pohang-tour-spots.json`과 `public/data/pohang-tour-spot-details.json`을 자동 사용합니다.
- 역할: LocgoHub 관광지는 `hub_spot`, 비중복 KorService2 관광지는 `general_spot`, 음식·숙박·교통·쇼핑·레저는 `support`로 구분합니다.
- 기본 지도는 `hub_spot` 123건을 보여주고, `전체 보기`에서 344건을 표시합니다. 검색은 344건 전체를 대상으로 합니다.
- 기존 코스·커뮤니티 목업 데이터와 화면 동작은 변경하지 않습니다.
- 장소 상세 사진이 부족하면 포항 촬영지로 확인되는 관광사진으로 보완합니다.
- 장소 상세에서 주변 정류장·경유 노선·실시간 도착정보를 확인할 수 있습니다.
- 길찾기에서 현재 출발 경로의 실시간 도착정보를 우선 반영하고, 경로 상세 지도에는 선택 방향으로 접근 중인 차량만 표시합니다.
- 버스 위치 API의 호출 제한·캐시·장애 처리 세부사항은 [실시간 포항 버스 연동 구현 기록](./realtime-bus.md)을 확인합니다.
- 기존 코스 화면에 포항 공식 걷기 코스 7건을 별도 표시합니다.
- 지도 검색은 통합 장소를 우선 검색하고, 결과가 없을 때 카카오 장소 검색을 사용합니다.
- 주소·사진이 없는 중심 장소는 사용자가 선택한 시점에만 카카오 주소와 관광사진을 보완합니다.
- 연관 관광지는 추천 순위로 노출하지 않고 다른 담당자가 사용할 후보 데이터로만 제공합니다.
