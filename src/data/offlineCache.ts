// Copia de lo último que se leyó bien, para poder ver el muro y los bloques sin conexión.
// shortcut: localStorage (unos 5 MB); si un muro no cupiera, simplemente no se guarda. Pasar a IndexedDB si crece.
const PREFIX = 'sw-cache:'
let owner = 'anon'

/** La copia es de cada cuenta: los borradores de una no se ven desde otra. */
export function setCacheOwner(userId: string | null | undefined) {
  owner = userId ?? 'anon'
}

export const cacheOwner = () => owner

/** Al salir no queda nada de esta persona: ni la copia ni los borradores de Entreno (cuestionarios con datos de salud, sesión a medias). */
export function clearOfflineCache() {
  // Las fotos de las paredes las guarda el service worker (public/sw.js), iguales para todas las cuentas
  if ('caches' in globalThis) void caches.delete('fotos-v1').catch(() => {})
  drop([PREFIX, 'spraywall-cuestionario', 'cuestionario:', 'spraywall-sesion:', 'chat-borrador:'])
}

/** Solo la copia de lectura, que se vuelve a hacer sola con conexión. */
export const dropCopies = () => drop([PREFIX])

const drop = (prefixes: string[]) => {
  for (const k of Object.keys(localStorage)) if (prefixes.some((p) => k.startsWith(p))) localStorage.removeItem(k)
}

export const isNetworkFailure = (e: unknown) =>
  !navigator.onLine || /failed to fetch|network|load failed/i.test(String((e as { message?: unknown })?.message ?? e))

/** Las copias guardadas de esta cuenta cuya clave empieza por `prefix` (para sacar un dato de una lista guardada). */
export function copies<T>(prefix: string): T[] {
  const start = `${PREFIX}${owner}:${prefix}`
  return Object.keys(localStorage).filter((k) => k.startsWith(start)).map((k) => JSON.parse(localStorage.getItem(k)!) as T)
}

/**
 * Pide `load`; si va bien guarda el resultado, y si falla por falta de red devuelve la última copia.
 * `other` busca el dato en otras copias (p. ej. un bloque dentro de la lista guardada) si no hay copia propia.
 */
export async function cached<T>(key: string, load: () => Promise<T>, other?: () => T | undefined): Promise<T> {
  const k = `${PREFIX}${owner}:${key}`
  const copy = (): T | undefined => {
    const raw = localStorage.getItem(k)
    return raw !== null ? (JSON.parse(raw) as T) : other?.()
  }
  // Sin red no se espera a que la librería agote sus reintentos (unos segundos por consulta)
  if (!navigator.onLine) { const c = copy(); if (c !== undefined) return c }
  try {
    const value = await load()
    try { localStorage.setItem(k, JSON.stringify(value)) } catch { /* sin sitio: se queda sin copia */ }
    return value
  } catch (e) {
    const c = isNetworkFailure(e) ? copy() : undefined
    if (c === undefined) throw e
    return c
  }
}
