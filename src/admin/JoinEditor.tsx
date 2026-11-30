import { useState } from 'react'
import { parseJoint, proposeSeam, resolvePanels, type Joint, type Seam } from '../data/joint.ts'
import { panelOutline, type Panel } from '../data/walls.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { ImagePointPicker } from './ImagePointPicker.tsx'
import { nextPanelOffset } from './layout.ts'
import { SEPARATE_GAP } from './seam.ts'

export type JoinChange = { id: string; joint: Joint | null; offsetX: number; offsetY: number }

type Props = {
  panels: Panel[]
  imageUrl: (p: Panel) => string
  busy?: boolean
  onSave: (changes: JoinChange[]) => void
  onCancel: () => void
}

const outlineOf = (p: Panel) => {
  const o = panelOutline(p)
  return o.length >= 3 ? o : [{ x: 0, y: 0 }, { x: p.width_px, y: 0 }, { x: p.width_px, y: p.height_px }, { x: 0, y: p.height_px }]
}

/**
 * Coloca los paneles con las uniones dadas. Las caras separadas que vienen detrás de una que ha
 * cambiado se recolocan a continuación, con un hueco; las demás se quedan donde estaban.
 */
function arrange(panels: readonly Panel[], joints: Readonly<Record<string, Joint | null>>, changed: ReadonlySet<string>): Panel[] {
  const placed: Panel[] = []
  let moved = false
  for (const p of [...panels].sort((a, b) => a.position - b.position)) {
    const joint = joints[p.id] ?? null
    moved ||= changed.has(p.id)
    let panel: Panel = { ...p, joint, matrix: undefined }
    if (!joint && moved && placed.length > 0) {
      const o = nextPanelOffset(placed, panel)
      panel = { ...panel, offset_x: o.offsetX + SEPARATE_GAP, offset_y: o.offsetY }
    }
    placed.push(resolvePanels([...placed, panel]).at(-1)!)
  }
  return placed
}

/** Corregir cómo se unen las caras (solo admin). No cambia fotos ni presas, así que los bloques siguen igual. */
export function JoinEditor({ panels, imageUrl, busy = false, onSave, onCancel }: Props) {
  const ordered = [...panels].sort((a, b) => a.position - b.position)
  const [joints, setJoints] = useState<Record<string, Joint | null>>(
    () => Object.fromEntries(ordered.map((p) => [p.id, parseJoint(p.joint)])))
  const [changed, setChanged] = useState<Set<string>>(new Set())
  /** Pareja que se está corrigiendo: el panel `index` con el anterior */
  const [index, setIndex] = useState(1)
  /** Puntos mientras falta alguno de los cuatro */
  const [draft, setDraft] = useState<{ prev: Point[]; next: Point[] } | null>(null)

  const previous = ordered[index - 1]
  const panel = ordered[index]
  const arranged = arrange(ordered, joints, changed)

  function set(id: string, joint: Joint | null) {
    setJoints((all) => ({ ...all, [id]: joint }))
    setChanged((c) => new Set(c).add(id))
  }

  const joint = panel ? joints[panel.id] ?? null : null
  const points = draft ?? { prev: joint?.prev ?? [], next: joint?.next ?? [] }

  function edit(next: { prev: Point[]; next: Point[] }) {
    if (next.prev.length === 2 && next.next.length === 2) {
      setDraft(null)
      set(panel!.id, { prev: next.prev as Seam, next: next.next as Seam })
    } else setDraft(next)
  }

  function save() {
    onSave(arranged.map((p) => ({ id: p.id, joint: joints[p.id] ?? null, offsetX: p.offset_x, offsetY: p.offset_y })))
  }

  // La unión no sirve si la arista está marcada al revés o tumbada
  const invalid = joint !== null && panel && !arranged.find((p) => p.id === panel.id)?.matrix

  return (
    <section className="wizard">
      <header className="wizard-head">
        <h2>Corregir unión</h2>
        <button type="button" className="link" onClick={onCancel}>Cancelar</button>
      </header>
      {!panel || !previous ? (
        <p className="wizard-hint">Con un solo panel no hay nada que unir.</p>
      ) : (
        <>
          <div className="join-pairs" role="group" aria-label="Pareja de paneles">
            {ordered.slice(1).map((p, i) => (
              <button key={p.id} type="button" className={i + 1 === index ? '' : 'secondary'} aria-pressed={i + 1 === index}
                onClick={() => { setIndex(i + 1); setDraft(null) }}>{ordered[i]!.name} + {p.name}</button>
            ))}
          </div>
          <div className="join-pairs" role="group" aria-label="Tipo de unión">
            <button type="button" className={joint ? '' : 'secondary'} aria-pressed={joint !== null}
              onClick={() => { setDraft(null); set(panel.id, joint ?? proposeSeam(outlineOf(previous), outlineOf(panel))) }}>Unidas</button>
            <button type="button" className={joint ? 'secondary' : ''} aria-pressed={joint === null}
              onClick={() => { setDraft(null); set(panel.id, null) }}>Separadas</button>
            {joint && <button type="button" className="link" onClick={() => setDraft({ prev: [], next: [] })}>Volver a marcar puntos</button>}
          </div>
          {(joint || draft) && (
            <>
              <p className="wizard-hint">1 (arriba) y 2 (abajo) en la arista común, en las dos fotos. Se pueden arrastrar.</p>
              <div className="seam-pickers">
                <ImagePointPicker imageUrl={imageUrl(previous)} width={previous.width_px} height={previous.height_px}
                  points={points.prev} maxPoints={2} onAddPoint={(q) => edit({ ...points, prev: [...points.prev, q] })}
                  onMovePoint={(i, q) => edit({ ...points, prev: points.prev.map((v, j) => (j === i ? q : v)) })} />
                <ImagePointPicker imageUrl={imageUrl(panel)} width={panel.width_px} height={panel.height_px}
                  points={points.next} maxPoints={2} onAddPoint={(q) => edit({ ...points, next: [...points.next, q] })}
                  onMovePoint={(i, q) => edit({ ...points, next: points.next.map((v, j) => (j === i ? q : v)) })} />
              </div>
            </>
          )}
          {invalid && <p role="alert" className="error wizard-error">Los puntos van primero arriba y luego abajo, en las dos fotos.</p>}
          <div className="picker">
            <WallViewer data={{ version: { id: '', name: 'Vista previa', created_at: '', published_at: null, is_active: false }, panels: arranged, holds: [] }}
              roles={{}} imageUrl={imageUrl} />
          </div>
        </>
      )}
      <div className="wizard-actions">
        <button type="button" disabled={busy || changed.size === 0 || Boolean(invalid) || draft !== null} onClick={save}>Guardar unión</button>
      </div>
    </section>
  )
}
