import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { plain, summary, type Message } from '../../lib/chat.ts'
import { toast } from '../../ui/toast.ts'
import { Ico, type IconName } from './pieces.tsx'

const touch = () => Boolean(window.matchMedia?.('(pointer: coarse)').matches)

/** La barra de escribir: +, el campo y la cámara. Con algo escrito, enviar. */
export function Composer({ draftKey, me, name, quote, edit, session, onDrop, onSend, onEdit, onPick, onTyping }: {
  /** Dónde se guarda lo que se deja a medias */
  draftKey: string
  me: string; name: string
  quote?: Message; edit?: Message; session?: string
  /** Quitar la cita, la sesión o la edición */
  onDrop: () => void
  onSend: (text: string) => void; onEdit: (m: Message, text: string) => void
  onPick: (from: 'galeria' | 'camara') => void; onTyping: (writing: boolean) => void
}) {
  const [draft, setDraft] = useState(() => localStorage.getItem(draftKey) ?? '')
  // Editar no pisa lo que se estaba escribiendo
  const [edited, setEdited] = useState({ id: edit?.id, text: edit?.body ?? '' })
  if (edited.id !== edit?.id) setEdited({ id: edit?.id, text: edit?.body ?? '' })
  const text = edit ? edited.text : draft
  const [more, setMore] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { try { if (draft) localStorage.setItem(draftKey, draft); else localStorage.removeItem(draftKey) } catch { /* sin sitio: no se guarda */ } }, [draft, draftKey])
  useEffect(() => { if (quote?.id || edit?.id || session) area.current?.focus() }, [quote?.id, edit?.id, session])
  // Crece con el texto hasta cinco líneas
  useLayoutEffect(() => { const a = area.current!; a.style.height = 'auto'; a.style.height = `${Math.min(a.scrollHeight, 132)}px` }, [text])

  const write = (v: string) => {
    if (edit) return setEdited({ id: edit.id, text: v })
    setDraft(v)
    onTyping(Boolean(v.trim()))
  }
  const send = () => {
    const t = plain(text)
    if (!t) return
    if (edit) {
      if (t === edit.body) return onDrop()
      if (!navigator.onLine) return toast('Sin conexión: guárdalo cuando vuelva')
      onEdit(edit, t)
      return onDrop()
    }
    setDraft('')
    onTyping(false)
    onSend(t)
  }
  const pick = (from: 'galeria' | 'camara') => { setMore(false); onPick(from) }
  const button = (n: IconName, label: string, onClick: () => void, open?: boolean) => (
    <button type="button" className={open ? 'w-suelto abierto' : 'w-suelto'} aria-label={label} aria-expanded={open} onClick={onClick}><Ico n={n} /></button>
  )
  const above = edit ? ['Editar el mensaje', summary(edit)] : quote ? [quote.sender_id === me ? 'Respondes a tu mensaje' : `Respondes a ${name}`, summary(quote)] : session ? ['Sobre su sesión', session] : null
  return (
    <div className="w-barra">
      {more && (
        <>
          <div className="w-tapa" onClick={() => setMore(false)} />
          <div className="w-menu w-adj" role="menu">
            <button type="button" role="menuitem" onClick={() => pick('galeria')}>Fotos y vídeos<Ico n="gallery" s={21} /></button>
            <button type="button" role="menuitem" onClick={() => pick('camara')}>Cámara<Ico n="camera" s={21} /></button>
          </div>
        </>
      )}
      {above && (
        <div className="w-citando">
          <span className="w-cita-t"><b>{above[0]}</b><small>{above[1]}</small></span>
          <button type="button" className="w-suelto" aria-label="Quitar" onClick={onDrop}><Ico n="x" s={18} /></button>
        </div>
      )}
      <div className="w-linea-e">
        {!edit && button('plus', 'Añadir fotos o vídeos', () => setMore(!more), more)}
        <div className="w-campo">
          <textarea ref={area} aria-label="Mensaje" placeholder="Mensaje" rows={1} maxLength={2000} value={text} onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !touch() && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
        </div>
        {!text.trim() && !edit
          ? button('camera', 'Cámara', () => pick('camara'))
          // Sin quitarle el foco al campo: el teclado sigue abierto
          : <button type="button" className="w-enviar" aria-label={edit ? 'Guardar el cambio' : 'Enviar'} disabled={!text.trim()} onMouseDown={(e) => e.preventDefault()} onClick={send}><Ico n="send" /></button>}
      </div>
    </div>
  )
}
