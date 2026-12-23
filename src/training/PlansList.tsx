import { shortDate } from '../lib/training.ts'
import { Link } from 'react-router'
import type { Plan } from '../data/training.ts'
import type { TrainingData } from './TrainingPage.tsx'

/** Para quién es un plan, en pocas palabras. */
export function planTarget(p: Plan, data: TrainingData, me: string): string {
  if (p.client_id === me) return 'Para mí'
  if (p.client_id) return data.names.get(p.client_id) ?? 'Cliente'
  if (p.group_id) return `Grupo ${data.groups.find((g) => g.id === p.group_id)?.name ?? ''}`.trim()
  return 'Plantilla'
}

/** Planes que he creado: plantillas, de clientes, de grupos o el mío. */
export function PlansList({ data, me, coach, onPick }: {
  data: TrainingData; me: string; coach: boolean
  /** Con él, tocar un plan lo elige en lugar de abrirlo. */
  onPick?: (p: Plan) => void
}) {
  const mine = data.plans.filter((p) => p.owner_id === me)
  return (
    <section aria-label="Planes">
      {mine.length === 0 && (
        <p className="muted">{coach ? 'Crea un plan como plantilla y asígnalo a un cliente o a un grupo.' : 'Crea tu plan de entrenamiento.'}</p>
      )}
      <ul className="rows" aria-label="Mis planes">
        {mine.map((p) => {
          const row = (
            <>
              <span><b>{p.name}</b><small>{planTarget(p, data, me)} · desde {shortDate(p.start_date, true)}</small></span>
              <span className="chevron" aria-hidden="true">›</span>
            </>
          )
          return (
            <li key={p.id}>
              {onPick ? <button type="button" className="row" onClick={() => onPick(p)}>{row}</button>
                : <Link className="row" to={`/entreno/planes/${p.id}`}>{row}</Link>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
