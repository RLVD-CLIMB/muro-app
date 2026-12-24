import { useState } from 'react'
import { answerManageRequest, type ManageRequest } from '../data/manageRequests.ts'
import { Sheet } from '../ui/Sheet.tsx'

type Props = {
  request: ManageRequest
  /** El rocódromo todavía no lo lleva nadie: responde el principal */
  orphan?: boolean
  onClose: () => void
  onDone: () => void
}

/** Alguien quiere llevar un rocódromo: aceptar, no aceptar o dejarlo para luego */
export function ManageSheet({ request, orphan, onClose, onDone }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function answer(accept: boolean) {
    setBusy(true)
    setError(null)
    try {
      await answerManageRequest(request.id, accept)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Sheet title={`${request.person} quiere llevar ${request.site}${orphan ? '' : ' contigo'}`} onClose={() => { if (!busy) onClose() }}>
      {orphan ? (
        <>
          <p>Todavía no lo lleva nadie. Si aceptas, podrá gestionar sus paredes, sus códigos y quién entra.</p>
          <p className="muted">Al aceptar se activa su suscripción de Administrador de sitio.</p>
        </>
      ) : <p>Podrá cambiar las paredes, los códigos y quién entra, igual que tú. Si no sabes quién es, no aceptes.</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" disabled={busy} onClick={() => void answer(true)}>Aceptar</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => void answer(false)}>No aceptar</button>
        <button type="button" className="link" disabled={busy} onClick={onClose}>Decidir luego</button>
      </div>
    </Sheet>
  )
}
