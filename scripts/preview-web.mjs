import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const root = resolve('dist');
const shell = resolve(root, 'index.html');
const port = Number(process.env.PORT ?? 4173);
await access(shell);
const mime = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};

createServer(async (request, response) => {
  const send = (status, body, type = 'text/plain') => {
    response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    response.end(request.method === 'HEAD' ? undefined : body);
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') return send(405, 'Method not allowed');

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
  } catch {
    return send(400, 'Bad request');
  }

  const route = pathname === '/' || (!extname(pathname) && request.headers.accept?.includes('text/html'));
  const file = route ? shell : resolve(root, '.' + pathname);
  if (file !== root && !file.startsWith(root + sep)) return send(404, 'Not found');
  const extension = extname(file);

  try {
    return send(200, await readFile(file), mime[extension] ?? 'application/octet-stream');
  } catch {
    return send(404, 'Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`RunnX PWA preview: http://127.0.0.1:${port}`));
