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
export function PlansList({ data, me, coach }: { data: TrainingData; me: string; coach: boolean }) {
  const mine = data.plans.filter((p) => p.owner_id === me)
  return (
    <section aria-label="Planes">
      <Link className="button" to="/entreno/planes/nuevo">Nuevo plan</Link>
      {mine.length === 0 && (
        <p className="muted">{coach ? 'Crea un plan como plantilla y asígnalo a un cliente o a un grupo.' : 'Crea tu plan de entrenamiento.'}</p>
      )}
      <ul className="plain-list plans" aria-label="Mis planes">
        {mine.map((p) => (
          <li key={p.id}>
            <Link to={`/entreno/planes/${p.id}`}><strong>{p.name}</strong></Link>
            <span className="muted">{planTarget(p, data, me)} · desde {new Date(`${p.start_date}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
