import { useEffect, useState } from 'react'
import { onAsk, type Question } from './ask.ts'
import { Sheet } from './Sheet.tsx'

/** Las confirmaciones de toda la app, en su propia hoja en vez de la ventana del navegador */
export function AskSheet() {
  const [q, setQ] = useState<Question | null>(null)
  useEffect(() => onAsk(setQ), [])
  if (!q) return null
  const reply = (ok: boolean) => { setQ(null); q.answer(ok) }
  const [, title = q.yes, body = q.text] = /^(¿[^?]*\?)\s*(.*)$/.exec(q.text) ?? []
  return (
    <Sheet title={title} onClose={() => reply(false)}>
      {body && <p>{body}</p>}
      <div className="sheet-actions">
        <button type="button" className={/^(Borrar|Quitar|Dejar de)/.test(q.yes) ? 'secondary danger' : undefined} onClick={() => reply(true)}>{q.yes}</button>
        <button type="button" className="link" onClick={() => reply(false)}>Cancelar</button>
      </div>
    </Sheet>
  )
}
