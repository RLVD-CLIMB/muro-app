// Avisos (push) y copia para usar la app sin conexión: el código, las fotos del muro y la portada.
// Los datos (bloques, muro) los guarda la propia app (src/data/offlineCache.ts); aquí no se toca ninguna API.
const CODE = 'codigo-v1'
const PHOTOS = 'fotos-v1'
const FIGURE = 'figura-v1' // personaje 3D, sus ejercicios y sus miniaturas: aparte, para que no echen al código de su copia
const KEEP = [CODE, PHOTOS, FIGURE]
const SCOPE = new URL(self.registration.scope)
const INDEX = SCOPE.href

// Al instalarse guarda todo el código de la app (lista que genera el build), no solo lo que se haya visitado.
// Si falla (sin red), no pasa nada: se irá guardando al usar la app.
async function precache() {
  const cache = await caches.open(CODE)
  const files = await (await fetch(`${INDEX}precache.json`, { cache: 'no-store' })).json()
  await Promise.all(files.map(async (f) => {
    const res = await fetch(`${INDEX}${f}`)
    if (usable(res)) await cache.put(`${INDEX}${f}`, res)
  }).map((p) => p.catch(() => {})))
}
self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(precache().catch(() => {}))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => !KEEP.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

// Una respuesta vacía (un fallo de la red de entrega) no se guarda: se quedaría rota para siempre
const usable = (res) => res.ok && res.headers.get('content-length') !== '0'

async function trim(name, max) {
  const cache = await caches.open(name)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)))
}

// La portada se pide siempre a la red (para ver las versiones nuevas) y, sin red, sale la última guardada
async function page(request) {
  const cache = await caches.open(CODE)
  try {
    const res = await fetch(request)
    if (usable(res)) await cache.put(INDEX, res.clone())
    return res
  } catch (e) {
    return (await cache.match(INDEX)) || Response.error()
  }
}

// Los ficheros con hash en el nombre no cambian nunca: primero la copia
async function fromCache(request, name, max) {
  const cache = await caches.open(name)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (usable(res)) { await cache.put(request, res.clone()); trim(name, max) }
  return res
}

// Fotos del muro, en Supabase. Siempre con CORS, para que sirvan a <img> y a <canvas>.
// La dirección temporal cambia cada día: se guardan por la fija, y así sirven también sin conexión
async function photo(url) {
  const cache = await caches.open(PHOTOS)
  const key = url.origin + url.pathname.replace('/object/sign/', '/object/public/')
  const hit = await cache.match(key)
  if (hit) return hit
  const res = await fetch(url.href, { mode: 'cors' })
  if (usable(res)) { await cache.put(key, res.clone()); trim(PHOTOS, 150) }
  return res
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin === SCOPE.origin) {
    if (request.mode === 'navigate') event.respondWith(page(request))
    else if (/\/assets\/[^/]+\.(bin|webp)$/.test(url.pathname)) event.respondWith(fromCache(request, FIGURE, 260))
    else if (url.pathname.startsWith(`${SCOPE.pathname}assets/`) || /\.(png|ico|woff2?|webmanifest)$/.test(url.pathname)) {
      event.respondWith(fromCache(request, CODE, 150))
    }
  } else if (/\/storage\/v1\/object\/(public|sign\/wall-photos)\//.test(url.pathname)) {
    event.respondWith(photo(url))
  }
})

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data?.json() ?? {} } catch { /* aviso sin datos */ }
  event.waitUntil(self.registration.showNotification(data.title || 'Spraywall', {
    body: data.body || 'Tienes algo nuevo en Entreno', icon: 'icons/icon-192.png', tag: data.tag,
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL('entreno', self.registration.scope).href
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((open) => {
    const app = open.find((c) => c.url.startsWith(self.registration.scope))
    return app ? app.focus().then((c) => c.navigate(url)) : self.clients.openWindow(url)
  }))
})
