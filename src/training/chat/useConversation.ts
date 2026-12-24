import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { deleteMessage, editMessage, getMessages, listMessages, listReads, markRead, outbox, PAGE, reactMessage, watchChat, type Doing } from '../../data/chat.ts'
import { chatMediaUrls } from '../../data/chatMedia.ts'
import type { Outbox, Outgoing } from '../../data/outbox.ts'
import { expired, type Attachment, type Message } from '../../lib/chat.ts'
import { toast } from '../../ui/toast.ts'

/** Un mensaje en pantalla: uno guardado, o uno que aún está saliendo (con `state`) */
export type Shown = Message & Partial<Pick<Outgoing, 'state' | 'progress' | 'why'>>
const NEVER = '1970-01-01'
const LINKS_MS = 50 * 60_000 // las direcciones de los archivos valen una hora

const onVisible = (cb: () => void) => { document.addEventListener('visibilitychange', cb); return () => document.removeEventListener('visibilitychange', cb) }
const byTime = (a: Message, b: Message) => Date.parse(a.created_at) - Date.parse(b.created_at)

/** Los datos de una conversación: lo guardado, lo que llega en vivo y lo que está por salir. Va con `key`: una por montaje. */
export function useConversation(coach: string, client: string, me: string, onRead?: () => void) {
  const [list, setList] = useState<Message[]>()
  const latest = useRef<Message[]>([])
  const more = useRef(false)
  const loading = useRef<Promise<void> | null>(null)
  const [opened, setOpened] = useState<{ readAt: string | null; until: string }>()
  const [reads, setReads] = useState<Record<string, string>>({})
  const [doing, setDoing] = useState<Doing>(null)
  const [failed, setFailed] = useState(false)
  const [out, setOut] = useState<Outgoing[]>([])
  // Lo que se envía se ve del móvil desde el principio, y después no hace falta volver a bajarlo
  const blobs = useRef(new Map<string, string>())
  const [local, setLocal] = useState<Record<string, string>>({})
  const box = useRef<Outbox | null>(null)
  const live = useRef<ReturnType<typeof watchChat> | null>(null)
  const again = useRef(() => {})
  /** Lo citado que no está en lo cargado */
  const [quoted, setQuoted] = useState<Record<string, Message>>({})

  const show = (l: Message[]) => { latest.current = l; setList(l) }
  /** Añade o cambia. Lo que llega en vivo puede venir sin lo que no ha cambiado: se junta con lo que había. */
  const put = useCallback((...ms: Message[]) => {
    const all = new Map(latest.current.map((m) => [m.id, m]))
    for (const m of ms) {
      const old = all.get(m.id), first = latest.current[0]
      // Un cambio en uno de más arriba, que aún no se ha cargado
      if (!old && more.current && first && byTime(m, first) < 0) continue
      all.set(m.id, { ...old, ...m })
    }
    show([...all.values()].sort(byTime))
  }, [])

  useEffect(() => {
    let alive = true, loaded = false
    const readReads = () => listReads(coach, client).then((r) => { if (alive) setReads(Object.fromEntries(r.map((x) => [x.user_id, x.read_at]))); return r })
    /** Lo último: al abrir, al volver y al reintentar */
    async function refresh() {
      const [page, r] = await Promise.all([listMessages(coach, client), readReads().catch(() => null)])
      if (!alive) return
      const full = page.length === PAGE, known = new Set(latest.current.map((m) => m.id))
      // Si de lo último no se conocía nada, queda un hueco en medio: se empieza por lo último
      const hole = loaded && full && !page.some((m) => known.has(m.id))
      if (hole) show(page)
      else put(...page)
      if (hole || !loaded) more.current = full
      loaded = true
      // Sin saber hasta dónde se había leído, no se marca nada como nuevo
      setOpened((o) => o ?? { readAt: r ? r.find((x) => x.user_id === me)?.read_at ?? null : new Date().toISOString(), until: page.at(-1)?.created_at ?? NEVER })
      setFailed(false)
    }
    const load = again.current = () => { refresh().catch(() => { if (alive) setFailed(true) }) }
    const chat = live.current = watchChat(coach, client, {
      message: (m) => { put(m); setQuoted((q) => (q[m.id] ? { ...q, [m.id]: { ...q[m.id], ...m } } : q)) }, read: (user, at) => setReads((r) => ({ ...r, [user]: at })), typing: setDoing,
      back: () => { if (navigator.onLine) load() },
    })
    load()
    let stop = () => {}
    outbox(me).then((b) => {
      if (!alive) return
      box.current = b
      const sync = (sent?: Message) => {
        if (sent?.coach_id === coach && sent.client_id === client) put(sent)
        const mine = b.list(coach, client), n = blobs.current.size
        for (const o of mine) o.files.forEach((f, i) => { const k = `${o.id}-${i}`; if (!blobs.current.has(k)) blobs.current.set(k, URL.createObjectURL(f.blob)) })
        if (blobs.current.size !== n) setLocal(Object.fromEntries(blobs.current))
        setOut(mine)
      }
      stop = b.subscribe(sync)
      sync()
    }).catch(() => {})
    return () => { alive = false; chat.stop(); stop() }
  }, [coach, client, me, put])

  // Se da por leído lo que se tiene delante, no lo que llega con el móvil en el bolsillo
  const visible = useSyncExternalStore(onVisible, () => document.visibilityState === 'visible')
  const last = opened && list?.filter((m) => m.sender_id !== me).at(-1)?.created_at
  useEffect(() => {
    if (!last || !visible || Date.parse(last) <= Date.parse(reads[me] ?? NEVER)) return
    markRead(coach, client, last).then(() => onRead?.()).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega algo nuevo o se vuelve
  }, [coach, client, last, visible])

  const older = useCallback((beforeShowing?: () => void) => {
    const first = latest.current[0]
    if (!more.current || !first) return Promise.resolve()
    return loading.current ??= listMessages(coach, client, first.created_at).then((page) => {
      more.current = page.length === PAGE
      if (!page.length) return
      beforeShowing?.()
      show([...page, ...latest.current])
    }).catch(() => toast('No se pudieron cargar los anteriores')).finally(() => { loading.current = null })
  }, [coach, client])

  const missing = [...new Set((list ?? []).flatMap((m) => (m.reply_to && !list!.some((x) => x.id === m.reply_to) && !quoted[m.reply_to] ? [m.reply_to] : [])))].join()
  useEffect(() => {
    if (missing) getMessages(missing.split(',')).then((ms) => setQuoted((q) => ({ ...q, ...Object.fromEntries(ms.map((m) => [m.id, m])) }))).catch(() => {})
  }, [missing])

  // Direcciones para ver los archivos
  const [links, setLinks] = useState<{ at: number; urls: Record<string, string> }>({ at: 0, urls: {} })
  const paths = (a: Attachment) => (expired(a) ? [] : a.poster ? [a.path, a.poster] : [a.path])
  const wanted = [...(list ?? []), ...Object.values(quoted)].flatMap((m) => m.attachments.flatMap(paths)).filter((p) => !links.urls[p]).join()
  useEffect(() => {
    if (wanted) chatMediaUrls(wanted.split(',')).then((u) => setLinks((l) => ({ at: l.at || Date.now(), urls: { ...l.urls, ...u } }))).catch(() => {})
  }, [wanted])
  useEffect(() => onVisible(() => setLinks((l) => (l.at && Date.now() - l.at > LINKS_MS ? { at: 0, urls: {} } : l))), [])
  useEffect(() => { const m = blobs.current; return () => { for (const u of m.values()) URL.revokeObjectURL(u); m.clear() } }, [])
  const urlOf = (m: Shown, i: number) => local[`${m.id}-${i}`] ?? links.urls[m.attachments[i]!.path]
  /** Lo que se ve en pequeño. `still`: es la portada, y no hace falta bajar nada del vídeo */
  const thumbOf = (m: Shown, i: number) => {
    const own = local[`${m.id}-${i}`], { path, poster } = m.attachments[i]!
    return own ? { url: own } : { url: links.urls[poster ?? path], still: Boolean(poster) }
  }

  const waiting = out.map(({ files, ...o }): Shown => ({
    ...o, attachments: files.map((f, i) => ({ ...f.meta, path: `${o.id}-${i}` })), edited_at: null, deleted_at: null, coach_reaction: null, client_reaction: null,
  }))
  const sent = new Set((list ?? []).map((m) => m.id))
  const all: Shown[] = [...(list ?? []), ...waiting.filter((m) => !sent.has(m.id))]

  /** Se ve al momento; si la base no lo admite, vuelve a como estaba y se dice */
  const change = (m: Message, next: Partial<Message>, run: Promise<void>) => {
    put({ ...m, ...next })
    run.catch((e: Error) => { put(m); toast(e.message) })
  }
  const mine = me === coach ? 'coach_reaction' as const : 'client_reaction' as const
  return {
    all, ready: Boolean(opened), failed, opened: opened ?? { readAt: null, until: NEVER }, doing, older, urlOf, thumbOf,
    readByOther: reads[me === coach ? client : coach],
    find: (id: string | null) => (id ? all.find((m) => m.id === id) ?? quoted[id] : undefined),
    reload: () => again.current(),
    typing: (what: Doing) => live.current?.typing(what),
    send(x: Partial<Pick<Outgoing, 'body' | 'reply_to' | 'session_log_id' | 'files'>>) {
      const o: Outgoing = { id: crypto.randomUUID(), coach_id: coach, client_id: client, sender_id: me, session_log_id: null, body: '', reply_to: null, at_second: null, files: [], created_at: new Date().toISOString(), state: 'pendiente', ...x }
      if (box.current) box.current.add(o)
      else void outbox(me).then((b) => b.add(o))
    },
    retry: (id: string) => box.current?.retry(id),
    cancel: (id: string) => box.current?.cancel(id),
    edit: (m: Message, body: string) => change(m, { body, edited_at: new Date().toISOString() }, editMessage(m.id, body)),
    remove: (m: Message) => change(m, { body: '', attachments: [], session_log_id: null, reply_to: null, coach_reaction: null, client_reaction: null, deleted_at: new Date().toISOString() }, deleteMessage(m)),
    myReaction: (m: Message) => m[mine],
    react(m: Message, emoji: string) { const next = m[mine] === emoji ? null : emoji; change(m, { [mine]: next }, reactMessage(m.id, next)) },
  }
}
export type Chat = ReturnType<typeof useConversation>
