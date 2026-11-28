#!/usr/bin/env node
// Serves the repo over http so the demo page can load the extension script
// without installing anything:  node scripts/serve.mjs  ->  http://localhost:5293/demo/index.html#run
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

export const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.md': 'text/plain; charset=utf-8',
};

export function serve(root, port = 0) {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(root, rel.endsWith('/') ? rel + 'index.html' : rel);
    // Never serve anything outside the repo folder.
    if (path.relative(root, file).startsWith('..')) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (import.meta.url === new URL(process.argv[1], 'file:///').href || process.argv[1]?.endsWith('serve.mjs')) {
  const root = path.resolve(import.meta.dirname, '..');
  const port = Number(process.env.PORT) || 5293;
  serve(root, port).then(() => console.log(`Serving ${root} at http://localhost:${port}/demo/index.html#run`));
}
