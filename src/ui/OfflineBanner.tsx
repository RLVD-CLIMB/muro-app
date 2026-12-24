import { useEffect, useSyncExternalStore } from 'react'
import { forgetRefused, pendingAscents, refusedAscents, sendPending } from '../data/pendingAscents.ts'
import { onPendingChange } from '../data/pendingQueue.ts'
import { pendingSessions } from '../training/pendingSessions.ts'
import { toast } from './toast.ts'

const RETRY_MS = 30_000
const names = new Intl.ListFormat('es')
const done = (n: number) => `${n} ${n === 1 ? 'bloque hecho' : 'bloques hechos'}`
const trained = (n: number) => `${n} ${n === 1 ? 'sesión' : 'sesiones'}`
const both = (blocks: number, sessions: number) => [blocks && done(blocks), sessions && trained(sessions)].filter(Boolean).join(' y ')

const subscribe = (cb: () => void) => {
  addEventListener('online', cb)
  addEventListener('offline', cb)
  const stop = onPendingChange(cb)
  return () => { removeEventListener('online', cb); removeEventListener('offline', cb); stop() }
}

/** Sin conexión la app enseña lo último guardado y deja apuntar: lo apuntado se envía al volver la red. */
export function OfflineBanner({ userId }: { userId?: string }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  const blocks = useSyncExternalStore(subscribe, () => (userId ? pendingAscents().length : 0))
  const sessions = useSyncExternalStore(subscribe, () => (userId ? pendingSessions.list().length : 0))
  const waiting = blocks + sessions
  const refused = useSyncExternalStore(subscribe, () => (userId ? refusedAscents().length : 0))
  const lost = useSyncExternalStore(subscribe, () => (userId ? pendingSessions.refused().length : 0))

  useEffect(() => {
    if (!userId || !online || !waiting) return
    const send = () => void Promise.all([sendPending(), pendingSessions.flush()]).then(([b, s]) => {
      if (b.sent || s.sent) toast(`Ya está enviado: ${both(b.sent, s.sent)}`)
    })
    send()
    // «Con conexión» puede ser una raya de cobertura que no llega a nada: se reintenta
    const timer = setInterval(send, RETRY_MS)
    return () => clearInterval(timer)
  }, [userId, online, waiting])

  // Los mensajes del chat que quedaron por enviar salen sin tener que entrar en él
  useEffect(() => { if (userId) void import('../data/chat.ts').then((m) => m.outbox(userId)).catch(() => {}) }, [userId])

  if (refused || lost) {
    return (
      <div className="offline-banner refused" role="alert">
        {refused > 0 && `No se pudo apuntar ${names.format(refusedAscents().map((a) => (a.name ? `«${a.name}»` : 'un bloque sin nombre')))}: la pared está apagada, el bloque ya no existe o ya no tienes acceso. `}
        {lost > 0 && `No se pudo guardar ${trained(lost)} de entreno. `}
        <button type="button" onClick={() => { forgetRefused(); pendingSessions.forget() }}>Entendido</button>
      </div>
    )
  }
  if (online && !waiting) return null
  return (
    <div className="offline-banner" role="status">
      {!online && `Sin conexión · ${waiting ? '' : userId ? 'lo que apuntes se enviará después' : 'solo lectura'}`}
      {waiting > 0 && `${both(blocks, sessions)} por enviar`}
    </div>
  )
}
