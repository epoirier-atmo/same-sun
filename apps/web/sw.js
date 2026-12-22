// Keeps the app and the map data it has used, so it opens without a connection.
// The build fills in the two values below. Weather and photos are kept by the
// page itself, see src/live.ts.
const VERSION = '__VERSION__', SHELL = __SHELL__
const NAME = `same-sun-app-${VERSION}`, HOME = new URL('./', self.location).href

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(NAME).then((c) => c.addAll(SHELL.map((u) => new Request(new URL(u, HOME), { cache: 'reload' })))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((n) => n.startsWith('same-sun-app-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim()))
})
self.addEventListener('message', (e) => {
  const used = Array.isArray(e.data?.used) ? e.data.used.filter((u) => typeof u === 'string' && u.startsWith(HOME)) : []
  e.waitUntil(caches.open(NAME).then((c) => Promise.all(used.map(async (u) => { if (!(await c.match(u))) await c.add(u).catch(() => {}) }))))
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(HOME)) return
  // The page: newest first, but do not wait long for it.
  if (request.mode === 'navigate') {
    const path = request.url.split(/[?#]/)[0]
    if (path !== HOME && path !== `${HOME}index.html`) return
    e.respondWith(fetch(request, { signal: AbortSignal.timeout(4000) }).then((r) => { if (!r.ok) throw r; return r }).catch(async () => (await caches.match(HOME)) ?? Response.error()))
    return
  }
  // Everything else has the version or a hash in its address, so it never changes.
  e.respondWith(caches.open(NAME).then(async (c) => {
    const kept = await c.match(request)
    if (kept) return kept
    const r = await fetch(request)
    if (r.ok) e.waitUntil(c.put(request, r.clone()).catch(() => {}))
    return r
  }))
})
