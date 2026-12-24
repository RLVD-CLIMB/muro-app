// Lo que se apunta sin cobertura: se guarda en el móvil y se envía cuando vuelve la conexión.
import { cacheOwner, dropCopies, isNetworkFailure } from './offlineCache.ts'
import { supabase } from './supabase.ts'

type Failure = { message: string; code?: string }
const WAIT_MS = 12_000
const CHANGED = 'pendientes'

export function onPendingChange(cb: () => void) {
  addEventListener(CHANGED, cb)
  return () => removeEventListener(CHANGED, cb)
}

/** `id` dice qué es lo mismo (lo nuevo sustituye a lo que esperaba); `insert` lo manda, y lanza el error si la base no lo admite. */
export function pendingQueue<T>(name: string, id: (row: T) => string, insert: (row: T) => Promise<unknown>) {
  // Aparte de la copia de lectura: al salir de la cuenta no se borra, espera a que esa persona vuelva a entrar
  const key = () => `${name}:${cacheOwner()}`
  // Lo que la base no admitió al enviarlo, hasta que la persona lo lee
  const refusedKey = () => `${name}-rechazado:${cacheOwner()}`
  const read = (k: string) => JSON.parse(localStorage.getItem(k) ?? '[]') as T[]
  const list = () => read(key())

  function write(k: string, rows: T[]) {
    if (!rows.length) localStorage.removeItem(k)
    else {
      const text = JSON.stringify(rows)
      try { localStorage.setItem(k, text) } catch {
        // Sin sitio: lo apuntado vale más que la copia para leer sin conexión, que se vuelve a hacer sola
        dropCopies()
        localStorage.setItem(k, text)
      }
    }
    dispatchEvent(new Event(CHANGED))
  }
  const save = (rows: T[]) => write(key(), rows)

  /** null si ha quedado guardado */
  async function attempt(row: T): Promise<Failure | null> {
    if (!navigator.onLine) return { message: 'network' }
    let timer = 0
    // Con una raya de cobertura la petición se queda colgada: a los 12 s se da por perdida
    const slow = new Promise<Failure>((done) => { timer = window.setTimeout(() => done({ message: 'network timeout' }), WAIT_MS) })
    try {
      return await Promise.race([insert(row).then(() => null), slow])
    } catch (e) {
      // El error de la base puede venir dentro del que se enseña
      return ((e as Error).cause ?? e) as Failure
    } finally { clearTimeout(timer) }
  }

  // El último envío de cada cosa: uno anterior que acaba más tarde ya no cambia lo guardado
  const latest = new Map<string, T>()

  /** La envía; sin conexión la deja guardada y devuelve 'pendiente'. Lanza el error de la base si la rechaza. */
  async function send(row: T): Promise<'pendiente' | undefined> {
    latest.set(id(row), row)
    const error = await attempt(row)
    if (latest.get(id(row)) !== row) return
    latest.delete(id(row))
    const others = list().filter((r) => id(r) !== id(row))
    if (error && isNetworkFailure(error)) {
      save([...others, row])
      return 'pendiente'
    }
    if (error) throw error
    if (others.length < list().length) save(others)
  }

  let sending = false
  /** Envía lo guardado. Lo que la base rechaza (pared retirada, bloque borrado) pasa a `refused`. */
  async function flush(): Promise<{ sent: number; refused: number }> {
    const result = { sent: 0, refused: 0 }
    if (sending || !navigator.onLine || !list().length) return result
    sending = true
    try {
      const owner = cacheOwner()
      const { data } = await supabase.auth.getSession()
      // Con la sesión caducada la base lo rechazaría todo y se perdería
      if (data.session?.user.id !== owner) return result
      for (const row of list()) {
        const error = await attempt(row)
        // Solo se descarta lo que la base rechaza de verdad (datos o permisos); un fallo suelto se reintenta
        if (error && !/^(22|23|42501|P0001)/.test(error.code ?? '')) break
        if (cacheOwner() !== owner) break
        // Si mientras tanto se ha vuelto a apuntar, lo nuevo se queda
        if (error) write(refusedKey(), [...read(refusedKey()), row])
        save(list().filter((r) => JSON.stringify(r) !== JSON.stringify(row)))
        if (error) result.refused++
        else result.sent++
      }
    } catch { /* se queda guardado para la próxima */ } finally { sending = false }
    return result
  }

  return { list, send, flush, refused: () => read(refusedKey()), forget: () => write(refusedKey(), []) }
}
