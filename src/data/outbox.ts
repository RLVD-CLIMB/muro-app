// Los mensajes del chat que están por enviar, con sus fotos y vídeos. Se guardan en el móvil: si se va la
// cobertura o se cierra la app, salen al volver. El identificador lo pone el móvil, así reenviar no duplica.
import type { Message } from '../lib/chat.ts'
import type { ChatFile } from './chatMedia.ts'
import { isNetworkFailure } from './offlineCache.ts'

export type Outgoing = {
  id: string; coach_id: string; client_id: string; sender_id: string; session_log_id: string | null; body: string
  reply_to: string | null; at_second: number | null; created_at: string
  files: ChatFile[]
  /** «fallo» es que la base no lo admite: no se insiste, lo reintenta la persona */
  state: 'pendiente' | 'subiendo' | 'fallo'
  /** Cuánto lleva, de 0 a 1, y por qué no se pudo, si la persona puede hacer algo */
  progress?: number; why?: string
}
/** Un mensaje por enviar. El identificador nace aquí */
export const newMessage = (coach_id: string, client_id: string, sender_id: string, x: Partial<Pick<Outgoing, 'body' | 'reply_to' | 'session_log_id' | 'files'>>): Outgoing => ({
  id: crypto.randomUUID(), coach_id, client_id, sender_id, session_log_id: null, body: '', reply_to: null, at_second: null, files: [], created_at: new Date().toISOString(), state: 'pendiente', ...x,
})
/** Quien envía cuenta cuánto lleva, y deja aquí los archivos ya reducidos */
export type Note = (x: Partial<Pick<Outgoing, 'progress' | 'files'>>) => void
/** Con un motivo que la persona puede entender y arreglar */
export class MediaError extends Error {}
/** La sesión abierta no es la de quien lo escribió: espera a que vuelva la suya. */
export class OtherAccount extends Error {}
export type Store = { all(): Promise<Outgoing[]>; put(o: Outgoing): Promise<unknown>; delete(id: string): Promise<unknown> }
export type Outbox = ReturnType<typeof createOutbox>

const TEXT_WAIT_MS = 15_000
/** Un vídeo puede tardar, pero no pasar un minuto entero sin avanzar */
const STUCK_MS = 60_000
const RETRY_MS = 30_000

export function createOutbox(store: Store, deliver: (o: Outgoing, wanted: () => boolean, note: Note) => Promise<Message>) {
  let items: Outgoing[] = [], me = ''
  const running = new Set<string>()
  let turn: Promise<unknown> = Promise.resolve()
  const listeners = new Set<(sent?: Message) => void>()
  const tell = (sent?: Message) => listeners.forEach((l) => l(sent))
  const get = (id: string) => items.find((o) => o.id === id)
  const keep = (o: Outgoing) => { void store.put(o).catch(() => { /* sin sitio: se envía igual, pero no sobrevive a cerrar la app */ }) }
  const forget = (id: string) => { items = items.filter((o) => o.id !== id); void store.delete(id).catch(() => {}) }
  function set(id: string, x: Partial<Outgoing>) {
    items = items.map((o) => (o.id === id ? { ...o, ...x } : o))
    const o = get(id)
    if (o && Object.keys(x).join() !== 'progress') keep({ ...o, progress: undefined }) // lo que lleva no se guarda: cambia sin parar
    tell()
  }

  async function run(id: string) {
    const o = get(id)
    if (!o || running.has(id)) return
    if (!navigator.onLine) { if (o.state !== 'pendiente') set(id, { state: 'pendiente' }); return }
    running.add(id)
    set(id, { state: 'subiendo', progress: undefined, why: undefined })
    // Con una raya de cobertura la petición se queda colgada
    let timer = 0, late = false, giveUp!: (e: Error) => void, done = () => {}
    const slow = new Promise<never>((_, no) => { giveUp = no })
    const watch = () => { clearTimeout(timer); timer = window.setTimeout(() => { late = true; giveUp(new Error('network timeout')) }, o.files.length ? STUCK_MS : TEXT_WAIT_MS) }
    const note: Note = (x) => {
      if (late) return
      watch()
      if (x.progress !== undefined) x = { ...x, progress: Math.round(x.progress * 100) / 100 }
      if (x.files || x.progress !== get(id)?.progress) set(id, x)
    }
    try {
      if (o.files.length) { // de uno en uno: el móvil no da para reducir varios vídeos a la vez, y así llegan en su orden
        const before = turn
        turn = new Promise<void>((ok) => { done = ok })
        await before
        if (!get(id)) return
      }
      watch()
      const sent = await Promise.race([deliver(o, () => !late && Boolean(get(id)), note), slow])
      const wanted = get(id)
      forget(id)
      tell(wanted && sent)
    } catch (e) {
      // El error de la red o de la base puede venir dentro del que se enseña
      if (e instanceof MediaError) set(id, { state: 'fallo', why: e.message })
      else if (get(id)) set(id, { state: e instanceof OtherAccount || isNetworkFailure((e as Error).cause ?? e) ? 'pendiente' : 'fallo' })
    } finally { clearTimeout(timer); running.delete(id); done() }
  }

  return {
    /** Lo que esta cuenta dejó por enviar. Lo de otra se queda guardado hasta que vuelva a entrar. */
    async open(user: string) {
      if (user === me) return
      me = user
      const all = await store.all().catch(() => [])
      if (user !== me) return
      items = all.filter((o) => o.sender_id === me).map((o): Outgoing => ({
        ...o, state: o.state === 'subiendo' ? 'pendiente' : o.state,
        // La versión anterior guardaba el vídeo tal como salió de la cámara: se reduce como los demás
        files: o.files.map((f) => (f.meta.kind === 'video' && !f.cut && !f.meta.seconds ? { ...f, cut: { from: 0, to: 60 } } : f)),
      }))
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
      tell()
    },
    list: (coach: string, client: string) => items.filter((o) => o.coach_id === coach && o.client_id === client),
    add(o: Outgoing) { items = [...items, o]; keep(o); tell(); void run(o.id) },
    retry(id: string) { void run(id) },
    cancel(id: string) { forget(id); tell() },
    async flush() { for (const o of items.filter((x) => x.state === 'pendiente')) await run(o.id) },
    subscribe(cb: (sent?: Message) => void) { listeners.add(cb); return () => { listeners.delete(cb) } },
  }
}

/** En IndexedDB, que admite archivos (localStorage no). */
export function deviceStore(): Store {
  let db: Promise<IDBDatabase> | undefined
  const open = () => (db ??= new Promise((ok, no) => {
    const r = indexedDB.open('spraywall-chat', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('salida', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  }))
  const run = async <T>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>) => {
    const begin = async () => (await open()).transaction('salida', mode)
    // El iPhone puede cerrar el almacén con la app dormida: se abre otra vez
    const tx = await begin().catch(() => { db = undefined; return begin() })
    return new Promise<T>((ok, no) => {
      const r = ask(tx.objectStore('salida'))
      tx.oncomplete = () => ok(r.result)
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  }
  return { all: () => run('readonly', (s) => s.getAll() as IDBRequest<Outgoing[]>), put: (o) => run('readwrite', (s) => s.put(o)), delete: (id) => run('readwrite', (s) => s.delete(id)) }
}

/** Envía lo que espera al volver la red o la app, y cada poco mientras quede algo. */
export function keepSending(box: Outbox): void {
  const go = () => { if (document.visibilityState === 'visible') void box.flush() }
  addEventListener('online', go)
  document.addEventListener('visibilitychange', go)
  setInterval(go, RETRY_MS)
  go()
}
