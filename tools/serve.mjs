import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
export function serve(port = 4410, { localOnly = false } = {}) {
  const connect = localOnly ? "'self'" : "'self' https://api.open-meteo.com";
  const root = new URL('../', import.meta.url);
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      const file = path === '/' ? 'index.html' : path.slice(1);
      const ok = /^(index\.html|404\.html|style\.css|envelope\.svg|icon\.svg|sw\.js|src\/[a-z]+\.js)$/.test(file);
      const name = ok ? file : '404.html';
      const body = await readFile(new URL(name, root));
      res.writeHead(ok ? 200 : 404, {
        'Content-Type': types[extname(name)] + '; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'self'; connect-src " + connect + "; object-src 'none'; base-uri 'none'",
      });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  return server.listen(port, '127.0.0.1');
}

if (fileURLToPath(import.meta.url) === process.argv[1]) serve().on('listening', () => console.log('http://127.0.0.1:4410'));
