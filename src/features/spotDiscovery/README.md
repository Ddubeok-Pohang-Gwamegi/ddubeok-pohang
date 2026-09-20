# Spot discovery XP

로그인 사용자가 지도를 열고 이동할 때 가까이 지난 포항 스팟을 모아 일괄 인증하는 기능이다. 코스 진행 여부와 이동수단은 제한하지 않으며, 계정당 각 스팟의 최초 인증에만 20 XP를 지급한다.

## 구조

- `domain/`: 거리·선분 근접 계산, GPS 품질 검사, 후보 중복 제거, 공간 인덱스, 레벨 정책
- `adapters/`: 브라우저 `watchPosition()` 어댑터와 위치 갱신 watchdog
- `components/`: 인증 후보 일괄 선택 UI
- `tests/`, `fixtures/`: 브라우저와 무관하게 실행되는 결정적 단위 테스트
- `tools/`: 카탈로그 감사, 공간 인덱스 벤치마크, GPS 경로 재생
- `src/state/SpotDiscoveryProvider.jsx`: 인증 세션, 오프라인 버퍼, Supabase RPC 연결
- `supabase/migrations/20260918000000_spot_discovery_xp.sql`: 서버 재검증과 원자적 XP 지급
- `supabase/migrations/20260918001000_spot_discovery_catalog.sql`: 현재 344개 스팟과 DB UUID 매핑

클라이언트 탐지는 빠른 피드백용이다. 최종 후보 판정, 최초 방문 중복 방지, XP와 레벨 변경은 항상 서버 RPC가 수행한다.

## 검증

```powershell
npm run check:spot-discovery
npm run audit:spot-discovery
npm run build
```

카탈로그가 변경되면 다음 명령으로 동기화 마이그레이션을 다시 생성한 뒤 변경 내용을 검토한다.

```powershell
npm run generate:spot-discovery-catalog
```

## 플랫폼 한계

브라우저는 화면 잠금이나 백그라운드 상태에서 GPS 콜백을 보장하지 않는다. 초기 지원 범위는 지도 화면이 활성화된 동안이며, 완전한 백그라운드 추적이 필요하면 네이티브 앱 또는 래퍼가 필요하다.
