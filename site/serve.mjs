// Serves dist/ under SITE_BASE, the way GitHub Pages serves a project site.
//   npm run build && npm run preview   →  http://localhost:4321/open-pattern-format/
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const base = (process.env.SITE_BASE ?? '/open-pattern-format/').replace(/\/?$/, '/');
const port = Number(process.env.PORT ?? 4321);
const types = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/markdown', '.js': 'text/javascript' };

createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url === '/' && base !== '/') return res.writeHead(302, { location: base }).end();
  let file = url.startsWith(base) ? join(dist, normalize(url.slice(base.length))) : null;
  if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file || !file.startsWith(dist) || !existsSync(file)) {
    res.writeHead(404, { 'content-type': 'text/html' });
    return res.end(readFileSync(join(dist, '404.html')));
  }
  res.writeHead(200, { 'content-type': `${types[extname(file)] ?? 'application/octet-stream'}; charset=utf-8` });
  res.end(readFileSync(file));
}).listen(port, () => console.log(`http://localhost:${port}${base}`));
