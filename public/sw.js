// Solo para las notificaciones: no guarda nada ni intercepta peticiones.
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
