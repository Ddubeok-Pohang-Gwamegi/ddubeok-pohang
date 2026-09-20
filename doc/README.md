# 프로젝트 문서 안내

문서는 설계·작업 당시의 기록입니다. 완료 여부와 테스트 수치는 각 문서의 작성 시점을 확인하고 현재 코드 및 실행 결과와 대조하세요. 특히 TODO와 과거 인계 문서를 현재 미완료 목록으로 그대로 해석하지 않습니다.

## 환경 설정과 검증

- [release-status-2026-09-19.md](./release-status-2026-09-19.md): 최신 코드 보완·운영 DB 검증·남은 작업

- [API_SETUP.md](./API_SETUP.md): API 연결과 배포 설정
- [DB_SETUP.md](./DB_SETUP.md): Supabase 설정
- [release-operations.md](./release-operations.md): 배포·운영 확인 절차
- [release-readiness.md](./release-readiness.md): P0·P1 보완 및 검증 기록
- [legal-finalization-2026-09-18.md](./legal-finalization-2026-09-18.md): 정식 서비스 전환 시 약관 보완 사항

## 기능별 설계와 결정

- [algorithm-v2.md](./algorithm-v2.md): 2차 길찾기 알고리즘과 연관 변경
- [algorithm.md](./algorithm.md): 1차 알고리즘 상세 구조 및 과거 검증 근거
- [realtime-bus.md](./realtime-bus.md): 실시간 버스 연동 기록
- [course-v2.md](./course-v2.md): 코스 구조 및 개선 기록
- [SHARED_COURSES.md](./SHARED_COURSES.md): 공개 코스 기능
- [route-design-v2.md](./route-design-v2.md): 길찾기 화면 디자인과 안내 모드 결정
- [spot-discovery-xp-plan.md](./spot-discovery-xp-plan.md): 방문 인증·경험치 정책
- [spot-discovery-catalog-audit.md](./spot-discovery-catalog-audit.md): 스팟 카탈로그 감사 근거
- [스팟 발견 모듈 안내](../src/features/spotDiscovery/README.md): 구현 모듈과 개발 도구

## 기획·진행 이력

- [info.md](../info.md): 서비스 기획과 공모전 소개 자료
- [plan.md](./plan.md): 개발 계획
- [TODO.md](./TODO.md): 길찾기 구현 작업 목록과 당시 진행 상황
- [history.md](./history.md): 개발 이력과 의사결정 근거
- [yj-handoff-2026-09-18.md](./yj-handoff-2026-09-18.md): 해당 시점의 인계 메모

## 2026-09-18 파일 정리 기록

저장소 참조 검색과 현재 코드 확인 후 다음 파일을 제거했습니다. 삭제 전 파일은 Git 이력에서 복원할 수 있습니다.

| 파일 | 정리 근거 |
| --- | --- |
| `out.json` | 코드·스크립트·문서에서 참조하지 않는 2026-07-18 관광지 응답 덤프. 배포용 데이터는 `public/data/`에 별도로 존재 |
| `src/assets/react.svg`, `src/assets/vite.svg` | 사용하지 않는 초기 템플릿 로고 |
| `scripts/clean-wording.mjs` | 문구·코스 표지 연결을 문자열 치환하는 일회성 스크립트. 해당 변경이 현재 코드에 반영됨 |
| `scripts/fix-shared-courses-provider.mjs` | 공개 코스 Provider에 대표 코스를 추가하는 일회성 스크립트. 해당 변경이 현재 코드에 반영됨 |

README의 기본 Vite 템플릿 설명도 프로젝트 안내로 교체했습니다.

마이그레이션·SQL 검증·데이터 생성 도구·이미지 출처 자료·설계 및 인계 기록은 유지합니다. `demoGraph.js`는 개발 도구에 사용되므로 유지합니다. `add-defensive-checks-mapview.mjs`의 치환 내용은 현재 코드에 모두 반영된 상태가 아니므로 이번 삭제 대상에서 제외했습니다.
