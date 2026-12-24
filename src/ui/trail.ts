import { useHref, useNavigate } from 'react-router'

/** Las dos pantallas de arriba de Entreno: debajo de ellas solo queda el muro. */
const HOME = /^[^?]*\/entreno\?tab=(resumen|hoy)$/
const KEY = 'camino'

/** Las direcciones por las que se ha pasado, por su sitio en el historial (`idx` lo pone el enrutador). */
export const trail = {
  at: () => (window.history.state as { idx?: number } | null)?.idx ?? -1,
  read(): string[] { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as string[] } catch { return [] } },
  note({ pathname, search }: { pathname: string; search: string }) {
    const all = trail.read()
    all[trail.at()] = pathname + search
    try { sessionStorage.setItem(KEY, JSON.stringify(all)) } catch { /* sin sitio: se vuelve sustituyendo */ }
  },
}

const last = (all: (string | null)[], is: (a: string | null) => boolean) => all.map(is).lastIndexOf(true)

/**
 * Cómo ir a una pantalla de más arriba sin dejar detrás las ya vistas: cuántos pasos atrás y qué hacer al llegar.
 * Si no está detrás y es de Entreno, queda justo encima de Hoy: «atrás» nunca recorre todo lo visitado.
 */
export function steps(all: string[], at: number, to: string): { back: number; then?: 'push' | 'replace' } {
  const before = all.slice(0, Math.max(at, 0))
  // El muro lleva en su dirección el bloque abierto y los filtros
  const found = last(before, (a) => a === to || (to.endsWith('/') && a?.split('?')[0] === to))
  if (found >= 0) return { back: at - found }
  const home = last(all.slice(0, at + 1), (a) => HOME.test(a ?? ''))
  if (home < 0 || !/\/entreno(\?|\/)/.test(to)) return { back: 0, then: 'replace' }
  const place = HOME.test(to) ? home : home + 1
  return place > at ? { back: 0, then: 'push' } : { back: at - place, then: 'replace' }
}

/** Dirección que sustituye a la pantalla a la que se acaba de volver, sin llegar a pintarla. La gasta `MotionRouter`. */
let detour: string | null = null
export function takeDetour() {
  const to = detour
  detour = null
  return to
}

/** Subir a una pantalla: la flecha de volver y las pestañas de Entreno. */
export function useUp() {
  const navigate = useNavigate(), root = useHref('/').replace(/\/$/, '')
  return (to: string) => {
    const full = root + to
    const { back, then } = steps(trail.read(), trail.at(), full)
    if (!back) return void navigate(to, { replace: then === 'replace' })
    detour = then ? full : null
    // Si el paso atrás no llega a darse, el siguiente no debe desviarse
    if (detour) setTimeout(() => { detour = null }, 1000)
    void navigate(-back)
  }
}
