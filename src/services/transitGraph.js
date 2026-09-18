/**
 * 노선망 그래프 로더 (브라우저 전용, fetch 사용).
 *
 * src/lib/routing/은 순수 모듈이라 fetch를 쓰지 않는다 — 그래서 이 파일이
 * routing 폴더 밖(src/services/)에 있다. `public/data/pohang-transit-graph.json`이
 * 없거나 손상됐으면 오류를 반환한다. 데모 그래프는 테스트에서만 사용한다.
 */
import { hydrateGraph } from '../lib/routing/graph.js';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry.js';

let graphRequest;

async function requestGraph() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('/data/pohang-transit-graph.json', {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    const raw = await response.json();
    if (!Array.isArray(raw.stops) || !raw.stops.length || !Array.isArray(raw.routes) || !raw.routes.length) {
      throw new Error('Empty transit graph');
    }
    return { graph: hydrateGraph(raw), isDemo: false };
  } catch (error) {
    reportOperationalEvent(OPERATIONAL_EVENTS.TRANSIT_GRAPH_LOAD_FAILED);
    throw new Error('길찾기 데이터를 불러오지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.', { cause: error });
  } finally {
    clearTimeout(timeout);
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
