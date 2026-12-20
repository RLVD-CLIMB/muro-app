import { useEffect, useState } from 'react'
import { disablePush, enablePush, pushState, type PushState } from '../data/push.ts'

/** Avisos en el móvil: mensajes e invitaciones de entreno. Cada persona los activa y los quita. */
export function PushToggle() {
  const [state, setState] = useState<PushState>('sin-configurar')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { pushState().then(setState).catch(() => {}) }, [])
  if (state === 'sin-configurar') return null
  const change = (action: () => Promise<PushState>) => {
    setError(null)
    action().then(setState).catch(() => setError('No se pudieron cambiar los avisos'))
  }
  return (
    <details className="group">
      <summary><span className="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4" /></svg></span><span className="txt">Avisos</span></summary>
      {state === 'no-disponible' && <p className="muted">En iPhone, añade antes Spraywall a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y ábrela desde ahí.</p>}
      {state === 'bloqueados' && <p className="muted">Los avisos están bloqueados. Actívalos en los ajustes del móvil para Spraywall.</p>}
      {(state === 'apagados' || state === 'encendidos') && (
        <label className="consent-check">
          <input type="checkbox" checked={state === 'encendidos'} onChange={(e) => change(e.target.checked ? enablePush : disablePush)} />
          <span>Avísame cuando me escriban o me inviten a entrenar</span>
        </label>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </details>
  )
}
