import type { PlanDetail } from '../data/training.ts'
import { sessionLine, WEEKDAYS, type PlanBlock } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { KindIcon, kindProps } from './kinds.tsx'

type Session = PlanDetail['sessions'][number]

/** Poner una sesión en un día: copiar una que ya está en el plan o empezar una nueva. */
export function AddSession({ detail, block, week, weekday, busy, onCopy, onNew, onClose }: {
  detail: PlanDetail; block: PlanBlock; week: number | null; weekday: number; busy: boolean; onCopy: (s: Session) => void; onNew: () => void; onClose: () => void
}) {
  // Primero las de la semana que se ve; las de otras fases, con su nombre delante
  const at = (s: Session) => (s.block_id === block.id ? -1 : detail.blocks.findIndex((b) => b.id === s.block_id)) * 10 + s.weekday
  const list = detail.sessions.filter((s) => (s.block_id === block.id ? s.week === week : s.week === null)).sort((a, b) => at(a) - at(b) || a.position - b.position)
  return (
    <Sheet title={`Añadir al ${WEEKDAYS[weekday]!.toLowerCase()}`} onClose={onClose}>
      <p className="sub">Copia una de este plan, con sus ejercicios, o empieza de cero.</p>
      <ul className="rows" aria-label="Sesiones del plan">
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" className="row" disabled={busy} onClick={() => onCopy(s)}>
              <span className="ex-thumb" {...kindProps(s.kind)} aria-hidden="true"><KindIcon kind={s.kind} /></span>
              <span className="row-txt"><b>{s.title}</b><small>{s.block_id !== block.id && `${detail.blocks.find((b) => b.id === s.block_id)?.name} · `}{sessionLine(detail.exercises.filter((e) => e.session_id === s.id))}</small></span>
            </button>
          </li>
        ))}
      </ul>
      <div className="sheet-actions"><button type="button" disabled={busy} onClick={onNew}>Sesión nueva</button></div>
    </Sheet>
  )
}
