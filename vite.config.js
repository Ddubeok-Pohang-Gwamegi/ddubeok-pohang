import { defineConfig } from 'vite'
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
export default defineConfig({
  plugins: [react(), localVercelApi()],
})
