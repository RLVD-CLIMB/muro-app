import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { prepareChatFile } from '../../data/chatMedia.ts'
import { actionsFor, dayLabel, rows, summary, type Action, type Attachment } from '../../lib/chat.ts'
import { calm } from '../../ui/motion.ts'
import { Sheet } from '../../ui/Sheet.tsx'
import { toast } from '../../ui/toast.ts'
import { useCloseWatcher } from '../../ui/useCloseWatcher.ts'
import { Bubble } from './Bubble.tsx'
import { Composer } from './Composer.tsx'
import { MessageMenu, type MenuItem } from './MessageMenu.tsx'
import { Face, Ico } from './pieces.tsx'
import { useConversation, type Shown } from './useConversation.ts'
import { useMessageGestures } from './useMessageGestures.ts'

const MAX_FILES = 4
/** A cuánto del final se considera que se está leyendo lo último */
const NEAR = 260
const onNetwork = (cb: () => void) => {
  addEventListener('online', cb)
  addEventListener('offline', cb)
  return () => { removeEventListener('online', cb); removeEventListener('offline', cb) }
}

/** Conversación entre un entrenador y un cliente, a pantalla completa. Va con `key`: una por pareja. */
export function Conversation({ coachId, clientId, me, name, subtitle, readOnly = false, others = 0, reply, onReplied, sessionLabel, onRead, onBack, onOpenProfile }: {
  coachId: string; clientId: string; me: string; name: string; subtitle?: string
  /** Ya no entrenan juntos: solo se puede leer */
  readOnly?: boolean
  /** Mensajes sin leer en otras conversaciones */
  others?: number
  /** Se contesta a una sesión apuntada */
  reply?: { id: string; label: string } | null; onReplied?: () => void; sessionLabel?: (logId: string) => string | undefined
  onRead?: () => void; onBack: () => void; onOpenProfile?: () => void
}) {
  const chat = useConversation(coachId, clientId, me, onRead)
  const { all, ready, older } = chat
  const [quoteId, setQuote] = useState<string | null>(null)
  const [editId, setEdit] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ bubble: HTMLElement; id: string } | null>(null)
  const [deleting, setDeleting] = useState<Shown | null>(null)
  const [media, setMedia] = useState<{ url: string; kind: Attachment['kind'] } | null>(null)
  const online = useSyncExternalStore(onNetwork, () => navigator.onLine)
  const [far, setFar] = useState(false)
  const [below, setBelow] = useState(0)
  const screen = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null)

  const toEnd = useCallback((smooth = true) => { const c = box.current; if (c) c.scrollTo?.({ top: c.scrollHeight, behavior: smooth && !calm() ? 'smooth' : 'instant' }) }, [])
  const gap = () => { const c = box.current!; return c.scrollHeight - c.scrollTop - c.clientHeight }

  // Al abrir se ve lo último, o lo primero sin leer
  useLayoutEffect(() => {
    if (!ready) return
    const c = box.current!, unread = c.querySelector<HTMLElement>('.w-nuevos')
    if (unread) c.scrollTop = Math.min(c.scrollHeight, unread.offsetTop - 110)
    else toEnd(false)
  }, [ready, toEnd])
  // Al cargar los de arriba, lo que se estaba leyendo no se mueve
  const height = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (height.current === null) return
    box.current!.scrollTop += box.current!.scrollHeight - height.current
    height.current = null
  }, [all.length])
  const loadOlder = () => older(() => { height.current = box.current!.scrollHeight })

  // Llega o sale algo nuevo: si se está abajo se sigue; si no, se cuenta en el botón de bajar
  const newest = all.at(-1), seen = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!newest || seen.current === newest.id) return
    const opening = seen.current === undefined
    seen.current = newest.id
    if (opening) return
    requestAnimationFrame(() => {
      if (!box.current) return
      if (newest.sender_id === me || gap() < NEAR + 160) toEnd()
      else setBelow((n) => n + 1)
    })
  }, [newest, me, toEnd])
  // El hueco de abajo sigue a la barra cuando crece, y lo último no se queda tapado
  useLayoutEffect(() => {
    const f = foot.current!, c = box.current!, watch = new ResizeObserver(() => {
      const stuck = gap() < 60
      screen.current!.style.setProperty('--pie', `${f.offsetHeight}px`)
      if (stuck) toEnd(false)
    })
    watch.observe(f)
    watch.observe(c)
    return () => watch.disconnect()
  }, [toEnd])
  // Con el teclado abierto el iPhone no encoge la página: la conversación se ajusta a lo que queda a la vista
  useEffect(() => {
    const v = window.visualViewport, s = screen.current!
    if (!v) return
    const fit = () => {
      const keyboard = innerHeight - v.height > 80
      s.style.height = keyboard ? `${v.height}px` : ''
      s.style.transform = keyboard && v.offsetTop ? `translate3d(0,${v.offsetTop}px,0)` : ''
      s.classList.toggle('teclado', keyboard)
    }
    v.addEventListener('resize', fit)
    v.addEventListener('scroll', fit)
    return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit) }
  }, [])

  const byId = (id: string | null) => all.find((m) => m.id === id)
  const answer = (id: string) => { const m = byId(id); if (m && !m.deleted_at && !m.state) { setEdit(null); setQuote(id) } }
  const openMenu = useCallback((bubble: HTMLElement, id: string) => {
    const at = document.activeElement as HTMLElement | null
    if (!at?.matches('.w-opciones')) at?.blur()
    setMenu({ bubble, id })
  }, [])
  const closeMenu = useCallback(() => setMenu(null), [])
  const gestures = useMessageGestures((bubble, id) => { if (byId(id) && !byId(id)!.deleted_at) openMenu(bubble, id) }, answer, readOnly)

  async function goTo(id: string) {
    const find = () => box.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)
    // Uno viejo aún no está cargado: se sube hasta él
    for (let before = -1; !find() && before !== (before = box.current!.querySelectorAll('[data-id]').length);) {
      await loadOlder()
      await new Promise((r) => requestAnimationFrame(r))
    }
    const row = find()
    if (!row) return
    row.scrollIntoView?.({ block: 'center', behavior: calm() ? 'instant' : 'smooth' })
    row.classList.add('destello')
    setTimeout(() => row.classList.remove('destello'), 1400)
  }

  function itemsFor(m: Shown): MenuItem[] {
    const copy: MenuItem = { icon: 'copy', text: 'Copiar', run: () => { void navigator.clipboard?.writeText(m.body).then(() => toast('Copiado')) } }
    // Lo que aún no ha salido solo se puede quitar
    if (m.state) return [...(m.body ? [copy] : []), { icon: 'delete', text: 'No enviar', run: () => chat.cancel(m.id), danger: true }]
    const items: Partial<Record<Action, MenuItem>> = {
      reply: { icon: 'reply', text: 'Responder', run: () => answer(m.id) },
      copy,
      edit: { icon: 'edit', text: 'Editar', run: () => { setQuote(null); setEdit(m.id) } },
      delete: { icon: 'delete', text: 'Eliminar', run: () => setDeleting(m), danger: true },
    }
    return actionsFor(m, me, readOnly).flatMap((a) => items[a] ?? [])
  }

  function pick(from: 'galeria' | 'camara') {
    const i = input.current!
    i.multiple = from === 'galeria'
    if (from === 'camara') i.setAttribute('capture', 'environment')
    else i.removeAttribute('capture')
    i.click()
  }
  /** Lo que acompaña a lo próximo que se envíe */
  function take() {
    const x = { reply_to: quoteId, session_log_id: reply?.id ?? null }
    setQuote(null)
    if (reply) onReplied?.()
    return x
  }
  async function sendFiles(picked: File[]) {
    if (!picked.length) return
    if (picked.length > MAX_FILES) toast(`Se envían hasta ${MAX_FILES} de una vez`)
    try {
      const files = await Promise.all(picked.slice(0, MAX_FILES).map(prepareChatFile))
      const photos = files.filter((f) => f.meta.kind === 'image'), x = take()
      // Las fotos van juntas; cada vídeo es su propio mensaje, para poder comentarlo
      if (photos.length) chat.send({ ...x, files: photos })
      for (const f of files) if (f.meta.kind === 'video') chat.send({ ...x, files: [f] })
    } catch (e) { toast((e as Error).message) }
  }

  const chosen = menu && byId(menu.id)
  const items = chosen ? itemsFor(chosen) : []
  const who = (
    <>
      <Face name={name} />
      <span><b role="heading" aria-level={1}>{name}</b><small aria-live="polite" className={chat.doing ? 'activo' : ''}>{chat.doing ? `${chat.doing}…` : online ? subtitle : 'Sin conexión'}</small></span>
    </>
  )
  // Sin poder cargar, al menos se ve lo que se está enviando
  const list = ready || chat.failed ? rows(all, me, chat.opened.readAt, chat.opened.until) : []
  const arrived = ready && newest && newest.sender_id !== me && Date.parse(newest.created_at) > Date.parse(chat.opened.until)
  return (
    <div ref={screen} className="w-chat">
      <header className="w-cab">
        <button type="button" className="w-redondo" aria-label="Volver" onClick={onBack}><Ico n="back" />{others > 0 && <span className="w-otros" aria-hidden="true">{others}</span>}</button>
        {onOpenProfile ? <button type="button" className="w-quien" onClick={onOpenProfile}>{who}</button> : <div className="w-quien">{who}</div>}
      </header>
      <div ref={box} className="w-rollo" onScroll={() => {
        const g = gap()
        if (g > NEAR !== far) setFar(g > NEAR)
        if (g <= NEAR && below) setBelow(0)
        if (box.current!.scrollTop < 200) void loadOlder()
      }}>
        <ol className="w-lista" aria-label={`Conversación con ${name}`} aria-busy={!ready && !chat.failed} {...gestures}>
          {chat.failed && !ready && <li className="w-vacio" role="alert">No se pudieron cargar los mensajes<button type="button" onClick={chat.reload}>Reintentar</button></li>}
          {ready && all.length === 0 && <li className="w-vacio"><Face name={name} s={72} /><b>Escribe a {name}</b><span>O mándale un vídeo de cómo lo haces.</span></li>}
          {list.map((r) => (
            <Fragment key={r.t === 'msg' ? r.m.id : r.t === 'day' ? r.at : 'unread'}>
              {r.t === 'day' ? <li className="w-dia">{dayLabel(r.at)}</li>
                : r.t === 'unread' ? <li className="w-nuevos">{r.n === 1 ? '1 mensaje sin leer' : `${r.n} mensajes sin leer`}</li>
                  : <Bubble m={r.m} first={r.first} last={r.last} chat={chat} me={me} name={name} sessionLabel={sessionLabel} onOpen={(url, kind) => setMedia({ url, kind })} onGo={(id) => void goTo(id)} onMenu={openMenu} />}
            </Fragment>
          ))}
          {chat.doing && <li className="w-fila suyo ult pri" aria-hidden="true"><div className="w-mueve"><div className="w-b w-puntos"><i /><i /><i /></div></div></li>}
        </ol>
        <p className="sr-only" role="log">{arrived && `${name}: ${summary(newest)}`}</p>
      </div>
      {far && (
        <button type="button" className="w-bajar" aria-label={below ? `Bajar, ${below} sin ver` : 'Ir al último mensaje'} onClick={() => { setBelow(0); toEnd() }}>
          <Ico n="down" />{below > 0 && <span className="w-otros">{below}</span>}
        </button>
      )}
      <div ref={foot} className="w-pie-chat">
        {readOnly ? <p className="w-fin">Ya no entrenáis juntos. Solo se puede leer.</p> : (
          <Composer draftKey={`chat-borrador:${me}:${coachId}:${clientId}`} me={me} name={name} quote={byId(quoteId)} edit={byId(editId)} session={reply?.label}
            onDrop={() => { if (editId) return setEdit(null); if (quoteId) return setQuote(null); onReplied?.() }}
            onSend={(body) => chat.send({ body, ...take() })} onEdit={chat.edit} onPick={pick} onTyping={(w) => chat.typing(w ? 'escribiendo' : null)} />
        )}
      </div>
      <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void sendFiles(f) }} />
      {menu && chosen && items.length > 0 && (
        <MessageMenu key={menu.id} bubble={menu.bubble} mine={chosen.sender_id === me} chosen={chat.myReaction(chosen)} items={items} onClose={closeMenu}
          onReact={readOnly || chosen.state ? undefined : (e) => chat.react(chosen, e)} />
      )}
      {deleting && (
        <Sheet title="¿Eliminar este mensaje?" onClose={() => setDeleting(null)}>
          <p className="muted">{`Desaparece también para ${name}.`}</p>
          <div className="sheet-actions">
            <button type="button" className="w-mal" onClick={() => { chat.remove(deleting); setDeleting(null) }}>Eliminar para los dos</button>
            <button type="button" className="link" onClick={() => setDeleting(null)}>Cancelar</button>
          </div>
        </Sheet>
      )}
      {media && <MediaView {...media} onClose={() => setMedia(null)} />}
    </div>
  )
}

/** Una foto o un vídeo a pantalla completa. */
function MediaView({ url, kind, onClose }: { url: string; kind: Attachment['kind']; onClose: () => void }) {
  useCloseWatcher(onClose)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => { close.current!.focus({ preventScroll: true }) }, [])
  // También el gesto de volver, que manda un Escape a la ventana
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  const label = kind === 'video' ? 'Vídeo' : 'Foto'
  return (
    <div className="w-visor" role="dialog" aria-modal="true" aria-label={label}>
      <header><button ref={close} type="button" className="w-redondo" aria-label="Cerrar" onClick={onClose}><Ico n="x" /></button></header>
      <div className="w-lienzo">{kind === 'video' ? <video src={url} controls autoPlay playsInline /> : <img src={url} alt="" />}</div>
    </div>
  )
}
