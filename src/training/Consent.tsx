import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { setTrainingConsent } from '../data/training.ts'

const CONSENT_TEXT = 'Acepto que Spraywall use mis entrenamientos de forma anónima para mejorar el diseño y el uso de la app y sus planes de entrenamiento.'
const COACH_CONSENT_TEXT = 'Acepto que Spraywall use los planes y ejercicios que preparo y mis entrenamientos de forma anónima para mejorar el diseño y el uso de la app y sus planes de entrenamiento.'
const consentText = (coach?: boolean | null) => (coach ? COACH_CONSENT_TEXT : CONSENT_TEXT)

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
        <a href={`${import.meta.env.BASE_URL}privacidad.html#entreno`} target="_blank" rel="noreferrer">Política de privacidad</a>
        <button type="button" role="switch" className="switch" aria-checked={on} aria-label="Usar mis entrenamientos de forma anónima"
          disabled={busy} onClick={toggle} />
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  )
}

/** La primera vez que alguien con entreno (invitado, con plan propio o entrenador) entra: aceptar o cerrar con la X. Cualquiera de las dos queda guardada. */
export function ConsentBanner() {
  const { profile, refreshProfile } = useAuth()
  const [closed, setClosed] = useState(false)
  // Solo con null expreso: un perfil guardado sin conexión de antes de la columna no pregunta
  if (closed || profile!.training_consent_at || profile!.training_consent_asked_at !== null) return null
  function answer(on: boolean) {
    setClosed(true)
    // Si no se puede guardar, volverá a preguntar la próxima vez
    setTrainingConsent(profile!.id, on).then(refreshProfile).catch(() => {})
  }
  return (
    <div className="sheet-backdrop mudanza-backdrop">
      <div className="sheet mudanza" role="dialog" aria-modal="true" aria-labelledby="permiso-titulo">
        <button type="button" className="round close" aria-label="Rechazar" onClick={() => answer(false)}>✕</button>
        <h2 id="permiso-titulo">Tus datos de entreno</h2>
        <p>{consentText(profile!.is_coach)}</p>
        <p className="muted">
          Es opcional y puedes cambiarlo cuando quieras en tu perfil.{' '}
          <a href={`${import.meta.env.BASE_URL}privacidad.html#entreno`} target="_blank" rel="noreferrer">Política de privacidad</a>
        </p>
        <button type="button" className="go" onClick={() => answer(true)}>Aceptar</button>
      </div>
    </div>
  )
}
