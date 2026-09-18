# 뚜벅포항

버스·도보·택시를 조합해 포항 여행 동선을 탐색하는 공모전 제출용 프로토타입입니다.

## 개발 환경

- Node.js 22 (`.nvmrc`, `package.json` 기준)
- 설치: `npm ci`
- 개발 서버: `npm run dev`
- 배포 전 전체 검사: `npm run check:release`
- 기본 Node가 24라면: `npm exec --yes --package=node@22 -- node scripts/check-release.mjs`

## 프로젝트 문서

- [최신 점검 및 남은 작업 (2026-09-19)](./doc/release-status-2026-09-19.md)

- [실시간 포항 버스 연동 구현 기록](./doc/realtime-bus.md)
- [API 연결·Vercel 배포 안내](./doc/API_SETUP.md)
- [DB(Supabase) 세팅 안내](./doc/DB_SETUP.md)
- [릴리스 운영 체크리스트](./doc/release-operations.md)
- [P0·P1 릴리스 준비 상태](./doc/release-readiness.md)
- [2차 길찾기 알고리즘](./doc/algorithm-v2.md)
- [개발 계획](./doc/plan.md)
- [구현 TODO](./doc/TODO.md)

- [전체 문서 안내 및 정리 기록](./doc/README.md)
