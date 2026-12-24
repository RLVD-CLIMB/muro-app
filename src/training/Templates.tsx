import { useState } from 'react'
import { useNavigate } from 'react-router'
import { TEMPLATES, templatePlan } from '../lib/onboarding.ts'
import { createFromSpec } from './createPlan.ts'
import { TemplateButton } from './TemplateButton.tsx'

/** Planes hechos para empezar: se crean y se abren para retocarlos. */
export function Templates({ clientId, today }: { clientId: string; today: string }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <section className="templates" aria-label="Plantillas">
      {error && <p role="alert" className="error">{error}</p>}
      {TEMPLATES.map((t) => (
        <TemplateButton key={t.name} name={t.name} detail={t.detail} week={t.week} disabled={busy} onClick={() => {
          setBusy(true)
          setError(null)
          createFromSpec(templatePlan(t), clientId, today)
            .then((id) => navigate(`/entreno/planes/${id}`))
            .catch(() => { setError('No se pudo crear el plan'); setBusy(false) })
        }} />
      ))}
    </section>
  )
}
