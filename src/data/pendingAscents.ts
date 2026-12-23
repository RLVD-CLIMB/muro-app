// «¡Hecho!» sin cobertura: se guarda en el móvil y se envía cuando vuelve la conexión.
import { cacheOwner, isNetworkFailure } from './offlineCache.ts'
import { supabase } from './supabase.ts'

export type PendingAscent = {
  /** Lo pone el móvil: si la primera vez llegó pero se perdió la respuesta, reenviarla no la duplica */
  id: string
  problem_id: string
  stars: number
  grade: number
  attempts: number
  climbed_on: string
  note: string
}

const WAIT_MS = 12_000
const CHANGED = 'pendientes'
// Aparte de la copia de lectura: al salir de la cuenta no se borra, espera a que esa persona vuelva a entrar
const key = () => `spraywall-pendientes:${cacheOwner()}`

export const pendingAscents = () => JSON.parse(localStorage.getItem(key()) ?? '[]') as PendingAscent[]

function save(list: PendingAscent[]) {
  if (list.length) localStorage.setItem(key(), JSON.stringify(list))
  else localStorage.removeItem(key())
  dispatchEvent(new Event(CHANGED))
}

export function onPendingChange(cb: () => void) {
  addEventListener(CHANGED, cb)
  return () => removeEventListener(CHANGED, cb)
}

/** null si ha quedado apuntada */
async function insert(row: PendingAscent): Promise<{ message: string; code?: string } | null> {
  if (!navigator.onLine) return { message: 'network' }
  let timer = 0
  // Con una raya de cobertura la petición se queda colgada: a los 12 s se da por perdida
  const slow = new Promise<{ error: { message: string } }>((done) => { timer = window.setTimeout(() => done({ error: { message: 'network timeout' } }), WAIT_MS) })
  try {
    const { error } = await Promise.race([supabase.from('ascents').insert(row), slow])
    return error && (error as { code?: string }).code !== '23505' ? error : null
  } catch (e) {
    return { message: String(e) }
  } finally { clearTimeout(timer) }
}

/** La envía; sin conexión la deja guardada y devuelve 'pendiente'. Lanza el error de la base si la rechaza. */
export async function sendAscent(row: PendingAscent): Promise<'pendiente' | undefined> {
  const error = await insert(row)
  if (!error) return
  if (!isNetworkFailure(error)) throw error
  save([...pendingAscents(), row])
  return 'pendiente'
}

let sending = false

/** Envía lo guardado. Lo que la base rechaza (pared retirada, bloque borrado) sale de la lista y se cuenta en `refused`. */
export async function sendPending(): Promise<{ sent: number; refused: number }> {
  const result = { sent: 0, refused: 0 }
  if (sending || !navigator.onLine || !pendingAscents().length) return result
  sending = true
  try {
    const owner = cacheOwner()
    const { data } = await supabase.auth.getSession()
    // Con la sesión caducada la base lo rechazaría todo y se perdería
    if (data.session?.user.id !== owner) return result
    for (const row of pendingAscents()) {
      const error = await insert(row)
      // Solo se descarta lo que la base rechaza de verdad (datos o permisos); un fallo suelto se reintenta
      if (error && !/^(22|23|42501|P0001)/.test(error.code ?? '')) break
      if (cacheOwner() !== owner) break
      save(pendingAscents().filter((p) => p.id !== row.id))
      if (error) result.refused++
      else result.sent++
    }
  } catch { /* se queda guardado para la próxima */ } finally { sending = false }
  return result
}
