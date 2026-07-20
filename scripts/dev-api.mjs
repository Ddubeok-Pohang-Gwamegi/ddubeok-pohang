import http from 'node:http';
import { URL } from 'node:url';
import { getTourSpotDetail, getTourSpots, toErrorResponse } from '../server/tour-api.mjs';

const HOST = '127.0.0.1';
const PORT = 8787;

function sendJson(response, status, body, cacheControl = 'no-store') {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
  });
  response.end(JSON.stringify(body));
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host ?? `${HOST}:${PORT}`}`);

  try {
    if (request.method === 'GET' && url.pathname === '/api/tour-spots') {
      sendJson(response, 200, await getTourSpots());
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/tour-spot-detail') {
      sendJson(response, 200, await getTourSpotDetail(url.searchParams.get('id')));
      return;
    }

    sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'API 경로를 찾을 수 없습니다.' } });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    sendJson(response, status, body);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`TourAPI development server: http://${HOST}:${PORT}`);
});
