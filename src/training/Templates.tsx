import { useState } from 'react'
import { useNavigate } from 'react-router'
import { TEMPLATES, templatePlan } from '../lib/onboarding.ts'
import { createFromSpec } from './createPlan.ts'

/** Planes hechos para empezar: se crean y se abren para retocarlos. `clientId` null = plantilla de entrenador. */
export function Templates({ clientId, today }: { clientId: string | null; today: string }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <section className="templates" aria-label="Plantillas">
      {error && <p role="alert" className="error">{error}</p>}
      {TEMPLATES.map((t) => (
        <button key={t.name} type="button" disabled={busy} onClick={() => {
          setBusy(true)
          setError(null)
          createFromSpec(templatePlan(t), clientId, today)
            .then((id) => navigate(`/entreno/planes/${id}`))
            .catch(() => { setError('No se pudo crear el plan'); setBusy(false) })
        }}>
          <span><strong>{t.name}</strong><small>{t.detail}</small></span>
          <span className="mini7" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((d) => <i key={d} data-tipo={t.week.find(([w]) => w === d)?.[1]} />)}</span>
        </button>
      ))}
    </section>
  )
}
