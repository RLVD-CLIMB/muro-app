import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import type { ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import { SaveSheet } from '../folders/SaveButton.tsx'
import type { Folders } from '../folders/useFolders.ts'
import { vibrate } from '../lib/sound.ts'
import { gradeLabel } from '../lib/grades.ts'
import { DoneIcon, InfoIcon } from '../ui/CardIcons.tsx'
import { problemGrade } from './filters.ts'
import { ProblemThumb } from './ProblemThumb.tsx'

const LONG_MS = 450
const SLOP = 10

/** Mantener pulsado llama a `onLong`; el clic que viene detrás se anula. */
export function useLongPress(onLong: (el: HTMLElement) => void) {
  const t = useRef<{ timer: number; x: number; y: number } | null>(null)
  const fired = useRef(false)
  const stop = () => { if (t.current) clearTimeout(t.current.timer); t.current = null }
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      fired.current = false
      const el = e.currentTarget
      t.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { fired.current = true; vibrate(10); onLong(el) }, LONG_MS) }
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (t.current && Math.hypot(e.clientX - t.current.x, e.clientY - t.current.y) > SLOP) stop()
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false } },
  }
}

const I = ({ d }: { d: string }) => <svg className="card-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
const FolderIcon = () => <I d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
const ShareIcon = () => <I d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
const SimilarIcon = () => <I d="M4 7h11M4 7l3-3M4 7l3 3M20 17H9M20 17l-3-3M20 17l-3 3" />

type Props = {
  problem: ProblemListItem
  wall: WallData | null
  folders: Folders
  anchor: DOMRect
  onClose: () => void
  onSimilar: (p: ProblemListItem) => void
}

/** Las acciones de un bloque, en una fila de burbujas sobre el bloque pulsado. */
export function ProblemActions({ problem, wall, folders, anchor, onClose, onSimilar }: Props) {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [note, setNote] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const detail = `/bloques/${problem.id}`
  async function share() {
    const url = `${location.origin}${detail}`
    try {
      if (navigator.share) await navigator.share({ title: problem.name, text: `${problem.name} · ${gradeLabel(problemGrade(problem))}`, url })
      else { await navigator.clipboard.writeText(url); setNote('Enlace copiado'); setTimeout(onClose, 900); return }
    } catch { /* cancelado */ }
    onClose()
  }
  const canSave = Boolean(profile) && !problem.is_draft
  const actions = [
    { id: 'hecho', label: '¡Hecho!', icon: <DoneIcon />, run: () => navigate(detail, { state: { hecho: true } }) },
    ...(canSave ? [{ id: 'carpeta', label: 'Carpeta', icon: <FolderIcon />, run: () => setSaving(true) }] : []),
    { id: 'compartir', label: 'Compartir', icon: <ShareIcon />, run: share },
    { id: 'parecidos', label: 'Parecidos', icon: <SimilarIcon />, run: () => { onSimilar(problem); onClose() } },
    { id: 'ver', label: 'Ver ficha', icon: <InfoIcon />, run: () => navigate(detail) },
  ]
  // Fuera de la tarjeta, que se mueve con transform y descolocaría la hoja
  if (saving) return createPortal(<SaveSheet problem={problem} folders={folders} onClose={onClose} />, document.body)
  const own = wall?.version.id === problem.version_id ? wall : null
  const cx = anchor.left + anchor.width / 2
  return createPortal(
    <div className="pa pa-reacciones" role="dialog" aria-label={`Acciones de ${problem.name}`} onClick={onClose}>
      {note && <p className="pa-note" role="status">{note}</p>}
      <div className="pa-ghost" style={{ left: anchor.left, top: anchor.top, width: anchor.width, height: anchor.height }}>
        <div className="pa-card">
          {own ? <ProblemThumb wall={own} roles={problem.roles} since={problem.created_at} /> : <span className="thumb" />}
          <b className="g">{gradeLabel(problemGrade(problem))}</b>
          <strong>{problem.name}</strong>
        </div>
      </div>
      <div className="pa-items" style={{ left: Math.max(Math.min(cx, innerWidth - 162), Math.min(162, innerWidth / 2)), top: Math.max(anchor.top - 70, 8) }}
        onClick={(e) => e.stopPropagation()}>
        {actions.map((a) => (
          <button key={a.id} type="button" onClick={a.run} aria-label={a.label}>
            {a.icon}<small>{a.label}</small>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  )
}
