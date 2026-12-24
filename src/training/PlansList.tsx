import { shortDate } from '../lib/training.ts'
import { Link } from 'react-router'
import type { Plan } from '../data/training.ts'
import type { TrainingData } from './TrainingPage.tsx'

/** Para quién es un plan, en pocas palabras. */
function planTarget(p: Plan, data: TrainingData, me: string): string {
  if (p.client_id === me) return 'Para mí'
  if (p.client_id) return data.names.get(p.client_id) ?? 'Cliente'
  if (p.group_id) return `Grupo ${data.groups.find((g) => g.id === p.group_id)?.name ?? ''}`.trim()
  return 'Plantilla'
}

/** Los planes de quien se entrena solo. */
export function PlansList({ data, me }: { data: TrainingData; me: string }) {
  const mine = data.plans.filter((p) => p.owner_id === me)
  return (
    <section aria-label="Planes">
      {mine.length === 0 && <p className="muted">Crea tu plan de entrenamiento.</p>}
      <ul className="rows" aria-label="Mis planes">
        {mine.map((p) => (
          <li key={p.id}>
            <Link className="row" to={`/entreno/planes/${p.id}`}>
              <span><b>{p.name}</b><small>{planTarget(p, data, me)} · desde {shortDate(p.start_date, true)}</small></span>
              <span className="chevron" aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
