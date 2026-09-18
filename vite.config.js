import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

function localVercelApi() {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next();
        try {
          const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
          const route = urlObj.pathname.replace('/api/', '').replace(/\.js$/, '');
          const filePath = path.resolve(process.cwd(), 'api', `${route}.js`);
          
          if (fs.existsSync(filePath)) {
            const moduleUrl = pathToFileURL(filePath).href + '?t=' + Date.now();
            const handler = await import(moduleUrl);
            const method = req.method || 'GET';
            
            if (handler[method]) {
              const webReq = new Request(urlObj.href, {
                method,
                headers: req.headers,
                body: ['GET', 'HEAD'].includes(method) ? undefined : req,
                ...(['GET', 'HEAD'].includes(method) ? {} : { duplex: 'half' }),
              });
              
              const webRes = await handler[method](webReq);
              res.statusCode = webRes.status;
              webRes.headers.forEach((value, key) => res.setHeader(key, value));
              
              const text = await webRes.text();
              res.write(text);
              res.end();
              return;
            }
          }
        } catch (e) {
          console.error('Local API Error:', e);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e.toString() }));
          return;
        }
        next();
      });
    }
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Vite는 기본적으로 .env 값을 클라이언트 번들(import.meta.env)에만 노출한다.
  // api/*.js → server/*.mjs는 서버 쪽 process.env.KTO_TOUR_API_KEY 등을 직접 읽으므로,
  // 로컬 `npm run dev`에서도 동작하려면 .env 값을 이 Node 프로세스의 process.env에 직접 넣어줘야 한다.
  // (Vercel 배포에서는 플랫폼이 이미 process.env에 주입해주기 때문에 이 문제가 없었다.)
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));

  return {
    plugins: [react(), localVercelApi()],
  };
})
