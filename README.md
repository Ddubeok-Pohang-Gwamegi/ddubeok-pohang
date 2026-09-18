# React + Vite

## 개발 환경

- Node.js 22 (`.nvmrc`, `package.json` 기준)
- 설치: `npm ci`
- 개발 서버: `npm run dev`
- 배포 전 전체 검사: `npm run check:release`

## 프로젝트 문서

- [실시간 포항 버스 연동 구현 기록](./doc/realtime-bus.md)
- [API 연결·Vercel 배포 안내](./doc/API_SETUP.md)
- [DB(Supabase) 세팅 안내](./doc/DB_SETUP.md)
- [릴리스 운영 체크리스트](./doc/release-operations.md)
- [P0·P1 릴리스 준비 상태](./doc/release-readiness.md)
- [다중경로 알고리즘 명세](./doc/algorithm.md)
- [개발 계획](./doc/plan.md)
- [구현 TODO](./doc/TODO.md)

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
