import { useState, type MouseEvent } from 'react'
import { useHref, useNavigate } from 'react-router'
import { Sheet } from './Sheet.tsx'
import { TabBar } from './TabBar.tsx'

/**
 * Para pantallas completas con trabajo a medias: las pestañas y el botón de salir preguntan antes
 * qué hacer con los cambios. `save` es opcional (no todo se puede guardar a medias) y dice si ha
 * ido bien.
 */
export function useLeaveGuard(dirty: boolean, save?: () => Promise<boolean>) {
  const navigate = useNavigate()
  const base = useHref('/')
  /** Lo que se iba a hacer; null = no se está saliendo */
  const [pending, setPending] = useState<{ go: () => void } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function request(go: () => void) {
    setError(null)
    if (dirty) setPending({ go })
    else go()
  }
  // Las pestañas son enlaces: se paran antes de que naveguen
  function onClickCapture(e: MouseEvent) {
    const link = (e.target as Element).closest('a[href]')
    if (!link || !dirty) return
    e.preventDefault()
    const to = `/${link.getAttribute('href')!.slice(base.length)}`
    request(() => navigate(to))
  }
  function leave() {
    const go = pending!.go
    setPending(null)
    go()
  }
  async function saveAndLeave() {
    setBusy(true)
    setError(null)
    const ok = await save!().catch(() => false)
    setBusy(false)
    if (ok) leave()
    else setError('No se pudo guardar')
  }

  return {
    request,
    /** Para el elemento que contiene la pantalla */
    props: { onClickCapture, 'data-sin-guardar': dirty || undefined },
    tabs: <TabBar />,
    dialog: pending && (
      <Sheet title="¿Qué hago con los cambios?" onClose={() => { if (!busy) setPending(null) }}>
        <p>Tienes cambios sin guardar.</p>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="sheet-actions">
          {save && <button type="button" disabled={busy} onClick={saveAndLeave}>Guardar cambios</button>}
          <button type="button" className="secondary danger" disabled={busy} onClick={leave}>Descartar cambios</button>
          <button type="button" className="link" disabled={busy} onClick={() => setPending(null)}>Seguir editando</button>
        </div>
      </Sheet>
    ),
  }
}
