import { useState, type ReactNode } from 'react'
import { usePaid } from '../auth/usePaid.ts'
import { shortDay } from '../lib/today.ts'
import { Sheet } from '../ui/Sheet.tsx'

const INCLUDES = [['Tus paredes', 'Añadirlas, cambiar las fotos y retirarlas'], ['Códigos y carteles', 'Para que entre tu gente'], ['Quién ha entrado', 'Verlo y quitar a quien quieras']] as const

/** Para gestionar un rocódromo hace falta el plan, y aquí se pide. `mine`: ya se sabe que lo lleva. Con las cuentas de pago apagadas sale `off`. */
export function PlanNotice({ mine, off = null }: { mine: boolean; off?: ReactNode }) {
  const paid = usePaid()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!paid) return off
  const since = paid.asked.get('sitio')

  async function want() {
    setBusy(true)
    setError(null)
    try {
      await paid!.want('sitio')
      setOpen(false)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <>
      <div className="card aviso-plan">
        <strong>{mine ? 'Para gestionarlo te falta el plan' : '¿Quieres gestionar tú los futuros cambios del rocódromo?'}</strong>
        {since ? <p role="status" className="muted">Pediste el plan el {shortDay(since)}. Te lo activa quien administra la app.</p> : (
          <>
            <p className="muted">{mine ? 'Pásate al de Administrador de sitio y podrás hacer los cambios tú.' : 'Pásate al plan de Administrador de sitio para poder gestionarlo.'}</p>
            <button type="button" className="link" onClick={() => { setError(null); setOpen(true) }}>Ver qué incluye</button>
          </>
        )}
      </div>
      {open && (
        <Sheet title="Administrador de sitio" onClose={() => { if (!busy) setOpen(false) }}>
          <p className="sub">Para gestionar tu rocódromo dentro de la app.</p>
          <ul className="incluye">{INCLUDES.map(([name, hint]) => <li key={name}><strong>{name}</strong><small>{hint}</small></li>)}</ul>
          <p className="muted">Pedirlo no te cobra nada. Le llega a quien administra la app, que lo activa y decide quién lleva cada rocódromo.</p>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={() => void want()}>Quiero este plan</button>
            <button type="button" className="link" disabled={busy} onClick={() => setOpen(false)}>Ahora no</button>
          </div>
        </Sheet>
      )}
    </>
  )
}
