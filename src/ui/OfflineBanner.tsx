import { useEffect, useState, useSyncExternalStore } from 'react'
import { onPendingChange, pendingAscents, sendPending } from '../data/pendingAscents.ts'
import { toast } from './toast.ts'

const RETRY_MS = 30_000
const done = (n: number) => `${n} ${n === 1 ? 'bloque hecho' : 'bloques hechos'}`

const subscribe = (cb: () => void) => {
  addEventListener('online', cb)
  addEventListener('offline', cb)
  const stop = onPendingChange(cb)
  return () => { removeEventListener('online', cb); removeEventListener('offline', cb); stop() }
}

/** Sin conexión la app enseña lo último guardado y deja apuntar: lo apuntado se envía al volver la red. */
export function OfflineBanner({ userId }: { userId?: string }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  const waiting = useSyncExternalStore(subscribe, () => (userId ? pendingAscents().length : 0))
  const [refused, setRefused] = useState(0)

  useEffect(() => {
    if (!userId || !online || !waiting) return
    const send = () => void sendPending().then((r) => {
      if (r.sent) toast(`Ya está enviado: ${done(r.sent)}`)
      if (r.refused) setRefused((n) => n + r.refused)
    })
    send()
    // «Con conexión» puede ser una raya de cobertura que no llega a nada: se reintenta
    const timer = setInterval(send, RETRY_MS)
    return () => clearInterval(timer)
  }, [userId, online, waiting])

  if (refused) {
    return (
      <div className="offline-banner refused" role="alert">
        No se pudo apuntar {done(refused)}: el bloque o la pared ya no están. <button type="button" onClick={() => setRefused(0)}>Entendido</button>
      </div>
    )
  }
  if (online && !waiting) return null
  return (
    <div className="offline-banner" role="status">
      {!online && `Sin conexión · ${waiting ? '' : userId ? 'lo que apuntes se enviará después' : 'solo lectura'}`}
      {waiting > 0 && `${done(waiting)} por enviar`}
    </div>
  )
}
