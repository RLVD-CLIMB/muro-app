// Los mensajes del chat que están por enviar, con sus fotos y vídeos. Se guardan en el móvil: si se va la
// cobertura o se cierra la app, salen al volver. El identificador lo pone el móvil, así reenviar no duplica.
import type { Attachment, Message } from '../lib/chat.ts'
import { isNetworkFailure } from './offlineCache.ts'

export type Outgoing = {
  id: string; coach_id: string; client_id: string; sender_id: string; session_log_id: string | null; body: string
  reply_to: string | null; at_second: number | null; created_at: string
  files: { blob: Blob; meta: Omit<Attachment, 'path'> }[]
  /** «fallo» es que la base no lo admite: no se insiste, lo reintenta la persona */
  state: 'pendiente' | 'subiendo' | 'fallo'
}
/** La sesión abierta no es la de quien lo escribió: espera a que vuelva la suya. */
export class OtherAccount extends Error {}
export type Store = { all(): Promise<Outgoing[]>; put(o: Outgoing): Promise<unknown>; delete(id: string): Promise<unknown> }
export type Outbox = ReturnType<typeof createOutbox>

const TEXT_WAIT_MS = 15_000
const RETRY_MS = 30_000

export function createOutbox(store: Store, deliver: (o: Outgoing, wanted: () => boolean) => Promise<Message>) {
  let items: Outgoing[] = [], me = ''
  const running = new Set<string>()
  const listeners = new Set<(sent?: Message) => void>()
  const tell = (sent?: Message) => listeners.forEach((l) => l(sent))
  const get = (id: string) => items.find((o) => o.id === id)
  const keep = (o: Outgoing) => { void store.put(o).catch(() => { /* sin sitio: se envía igual, pero no sobrevive a cerrar la app */ }) }
  const forget = (id: string) => { items = items.filter((o) => o.id !== id); void store.delete(id).catch(() => {}) }
  function set(id: string, state: Outgoing['state']) {
    items = items.map((o) => (o.id === id ? { ...o, state } : o))
    const o = get(id)
    if (o) keep(o)
    tell()
  }

  async function run(id: string) {
    const o = get(id)
    if (!o || running.has(id)) return
    if (!navigator.onLine) { if (o.state !== 'pendiente') set(id, 'pendiente'); return }
    running.add(id)
    set(id, 'subiendo')
    let timer = 0
    // Con una raya de cobertura la petición se queda colgada. Un vídeo sí puede tardar: ese no tiene tope
    const slow = new Promise<never>((_, no) => { if (!o.files.length) timer = window.setTimeout(() => no(new Error('network timeout')), TEXT_WAIT_MS) })
    try {
      const sent = await Promise.race([deliver(o, () => Boolean(get(id))), slow])
      const wanted = get(id)
      forget(id)
      tell(wanted && sent)
    } catch (e) {
      // El error de la red o de la base puede venir dentro del que se enseña
      if (get(id)) set(id, e instanceof OtherAccount || isNetworkFailure((e as Error).cause ?? e) ? 'pendiente' : 'fallo')
    } finally { clearTimeout(timer); running.delete(id) }
  }

  return {
    /** Lo que esta cuenta dejó por enviar. Lo de otra se queda guardado hasta que vuelva a entrar. */
    async open(user: string) {
      if (user === me) return
      me = user
      const all = await store.all().catch(() => [])
      if (user !== me) return
      items = all.filter((o) => o.sender_id === me).map((o): Outgoing => (o.state === 'subiendo' ? { ...o, state: 'pendiente' } : o))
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
