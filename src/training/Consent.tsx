import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { setTrainingConsent } from '../data/training.ts'

export const CONSENT_TEXT = 'Acepto que Spraywall use mis entrenamientos de forma anónima para mejorar el diseño y el uso de la app y sus planes de entrenamiento.'

/** Permiso de datos del entreno en Perfil: se da y se quita cuando se quiera. */
export function TrainingConsent() {
  const { profile, refreshProfile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const on = Boolean(profile!.training_consent_at)
  async function toggle() {
    setBusy(true)
    setError(null)
    try {
      await setTrainingConsent(profile!.id, !on)
      await refreshProfile()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el permiso')
    }
    setBusy(false)
  }
  return (
    <section aria-label="Datos del entreno" className="consent">
      <div className="hide-row">
        <span>{CONSENT_TEXT}</span>
        <button type="button" role="switch" className="switch" aria-checked={on} aria-label="Usar mis entrenamientos de forma anónima"
          disabled={busy} onClick={toggle} />
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  )
}
