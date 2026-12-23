import { useState } from 'react'
import type { SiteRequest } from '../data/siteRequests.ts'
import { PhotoGrid } from '../ui/PhotoGrid.tsx'
import { Sheet } from '../ui/Sheet.tsx'

const ISSUES = ['Movida', 'Torcida', 'Oscura', 'Hay gente delante', 'Falta un trozo']
/** `run` enseña el error dentro de la hoja y dice si ha salido bien */
type Props = { request: SiteRequest; busy: boolean; error: string | null; onClose: () => void }

const grid = (r: SiteRequest) => r.photos.map((p) => ({ id: p.path, src: p.url }))
const flip = (set: ReadonlySet<string>, id: string) => { const next = new Set(set); if (!next.delete(id)) next.add(id); return next }

export function AskPhotosSheet({ request, who, busy, error, onClose, onSend }: Props & { who: string; onSend: (issues: Record<string, string>, note: string) => void }) {
  const [bad, setBad] = useState<ReadonlySet<string>>(new Set())
  const [issue, setIssue] = useState<string | null>(null)
  const [note, setNote] = useState('')
  return (
    <Sheet title="Pedir otras fotos" onClose={onClose}>
      <p className="sub">Le llegará a {who} en su solicitud.</p>
      <p className="fieldlbl">¿Cuál no sirve?</p>
      <PhotoGrid small label="¿Cuál no sirve?" photos={grid(request)} selected={bad} onSelect={(id) => setBad(flip(bad, id))} />
      <p className="fieldlbl">¿Qué le pasa?</p>
      <div className="motivos" role="group" aria-label="¿Qué le pasa?">
        {ISSUES.map((x) => <button key={x} type="button" className="pill" aria-pressed={issue === x} onClick={() => setIssue(x)}>{x}</button>)}
      </div>
      <label>Algo más (opcional)<input maxLength={200} placeholder="Ej. Ponte más lejos" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" disabled={busy || bad.size === 0 || !issue} onClick={() => onSend(Object.fromEntries([...bad].map((p) => [p, issue!])), note)}>Pedir otras fotos</button>
        <button type="button" className="link" disabled={busy} onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}

export function MountWallSheet({ request, busy, error, onClose, onStart }: Props & { onStart: (name: string, paths: string[]) => void }) {
  const [name, setName] = useState('Pared principal')
  // Las que hay que repetir no sirven para montarla
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(request.photos.filter((p) => !p.issue).map((p) => p.path)))
  const paths = request.photos.map((p) => p.path).filter((p) => chosen.has(p))
  return (
    <Sheet title="Montar la pared" onClose={onClose}>
      <p className="sub">Se crea en {request.name}, en preparación: no la ve nadie hasta que se publique.</p>
      <label>Nombre de la pared<input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <p className="fieldlbl">Qué fotos usar</p>
      <PhotoGrid small check label="Qué fotos usar" photos={grid(request)} selected={chosen} onSelect={(id) => setChosen(flip(chosen, id))} />
      <p className="muted">Ahora harás lo de siempre: marcar el contorno, enderezar y detectar las presas.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" disabled={busy || paths.length === 0 || !name.trim()} onClick={() => onStart(name, paths)}>
          {busy ? 'Preparando las fotos…' : paths.length === 1 ? 'Empezar con 1 foto' : `Empezar con ${paths.length} fotos`}
        </button>
        <button type="button" className="link" disabled={busy} onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}

export function RejectSheet({ busy, error, onClose, onSend, who }: Omit<Props, 'request'> & { who: string; onSend: (note: string) => void }) {
  const [note, setNote] = useState('')
  return (
    <Sheet title="Rechazar la solicitud" onClose={onClose}>
      <p className="sub">{who} verá el motivo y podrá pedirlo otra vez. Las fotos se borran.</p>
      <label>Motivo<input maxLength={200} placeholder="Ej. No es un sitio abierto al público" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" className="secondary danger" disabled={busy || !note.trim()} onClick={() => onSend(note.trim())}>Rechazar solicitud</button>
        <button type="button" className="link" disabled={busy} onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}
