import { useSyncExternalStore } from 'react'

// Cuántas solicitudes de rocódromo esperan al administrador principal. Las cuenta `RequestsWatch`; a los demás les sale 0
let pending = 0
const listeners = new Set<() => void>()

export function setPendingRequests(n: number) {
  pending = n
  listeners.forEach((l) => l())
}
export const usePendingRequests = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => pending)
export const pendingLabel = (n: number) => `${n} ${n === 1 ? 'solicitud' : 'solicitudes'} por revisar`
