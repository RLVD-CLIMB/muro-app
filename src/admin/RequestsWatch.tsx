import { useEffect } from 'react'
import { countPendingRequests, watchRequests } from '../data/siteRequests.ts'
import { setPendingRequests } from '../ui/pendingRequests.ts'

/** Del administrador principal, en toda la app: mantiene al día la marca de solicitudes por revisar. */
export function RequestsWatch() {
  useEffect(() => {
    let alive = true
    const read = () => { countPendingRequests().then((n) => { if (alive) setPendingRequests(n) }).catch(() => { /* se queda lo último que se sabía */ }) }
    read()
    const stop = watchRequests(read)
    return () => { alive = false; stop(); setPendingRequests(0) }
  }, [])
  return null
}
