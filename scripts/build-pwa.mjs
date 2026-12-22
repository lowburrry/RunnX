import { createHash } from 'node:crypto';
import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const dist = resolve('dist');

// Hosts such as Vercel never upload folders named node_modules, so fonts and images must move.
await rename(resolve(dist, 'assets/node_modules'), resolve(dist, 'assets/vendor')).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
});
for (const name of await readdir(resolve(dist, '_expo'), { recursive: true })) {
  if (!name.endsWith('.js')) continue;
  const path = resolve(dist, '_expo', name);
  await writeFile(path, (await readFile(path, 'utf8')).replaceAll('assets/node_modules/', 'assets/vendor/'));
}
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => resolve(entry.parentPath, entry.name).slice(dist.length + 1).split(sep).join('/'))
  .filter((file) => /^(?:_expo|assets|icons)\//.test(file) || ['index.html', 'manifest.webmanifest', 'favicon.ico'].includes(file))
  .sort();

const hash = createHash('sha256');
for (const file of files) {
  hash.update(file).update('\0').update(await readFile(resolve(dist, file))).update('\0');
}

const worker = `\
const prefix = 'runnx-shell-';
const cacheName = prefix + ${JSON.stringify(hash.digest('hex').slice(0, 16))};
const paths = ${JSON.stringify(files.map((file) => '/' + file.split('/').map(encodeURIComponent).join('/')))};
const shell = '/index.html';
const assets = new Set(paths);

function assetKey(pathname) {
  try {
    return pathname.split('/').map((part) => encodeURIComponent(decodeURIComponent(part))).join('/');
  } catch {
    return null;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(paths.map((path) => new Request(path, { cache: 'reload' }))),
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(shell)) ?? Response.error();
    }));
  } else if (!url.search) {
    const key = assetKey(url.pathname);
    if (assets.has(key)) {
      event.respondWith(caches.open(cacheName).then(async (cache) =>
        (await cache.match(key)) ?? fetch(request),
      ));
    }
  }
});
`;

await writeFile(resolve(dist, 'sw.js'), worker);
console.log(`Prepared offline shell with ${files.length} static files.`);
