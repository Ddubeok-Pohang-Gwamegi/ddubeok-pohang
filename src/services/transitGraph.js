/**
 * 노선망 그래프 로더 (브라우저 전용, fetch 사용).
 *
 * src/lib/routing/은 순수 모듈이라 fetch를 쓰지 않는다 — 그래서 이 파일이
 * routing 폴더 밖(src/services/)에 있다. `public/data/pohang-transit-graph.json`이
 * 아직 크롤링되지 않았으면(Phase 1 미실행) 데모 노선망으로 대체한다.
 */
import { hydrateGraph } from '../lib/routing/graph.js';
import { buildDemoGraph } from '../lib/routing/demoGraph.js';

let graphRequest;

async function requestGraph() {
  try {
    const response = await fetch('/data/pohang-transit-graph.json', {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    const raw = await response.json();
    return { graph: hydrateGraph(raw), isDemo: false };
  } catch (error) {
    console.warn('[transitGraph] 실제 노선망을 불러오지 못해 데모 데이터를 씁니다:', error.message);
    return { graph: buildDemoGraph().raw, isDemo: true };
  }
}

/** 결과를 세션 동안 캐시한다 — 검색마다 다시 fetch하지 않는다. */
export function loadTransitGraph() {
  if (!graphRequest) {
    graphRequest = requestGraph().catch((error) => {
      graphRequest = undefined;
      throw error;
    });
  }
  return graphRequest;
}
