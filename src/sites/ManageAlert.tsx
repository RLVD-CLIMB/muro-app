import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { usePaidOn } from '../auth/usePaid.ts'
import { listManageRequests, seenManageRequest, type ManageRequest } from '../data/manageRequests.ts'
import { BUSY } from '../ui/Guide.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { ManageSheet } from './ManageSheet.tsx'

/** Pantallas en las que no se interrumpe: las del alta y la que ya enseña la respuesta */
const QUIET = /^\/(login|unirse|elegir-cuenta|invitacion|llevar-rocodromo|restablecer|mi-rocodromo)(\/|$)/

/**
 * Al abrir la app: quien pide llevar un rocódromo que llevo, y la respuesta a lo que pedí.
 * El principal no tiene aquí las primeras: están en «Por hacer». «Decidir luego» calla hasta que se vuelva a abrir.
 */
export function ManageAlert() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const paid = usePaidOn()
  const { pathname } = useLocation()
  const [queue, setQueue] = useState<ManageRequest[]>([])
  const [shown, setShown] = useState<ManageRequest | null>(null)
  const me = profile!.id
  const owner = profile!.is_owner

  useEffect(() => {
    if (!paid) return
    listManageRequests().then((all) => setQueue([
      ...(owner ? [] : all.filter((r) => r.userId !== me && r.state === 'pendiente')),
      ...all.filter((r) => r.userId === me && r.state !== 'pendiente' && !r.seenAt),
    ]), () => {})
  }, [paid, me, owner])

  const next = queue[0]
  const quiet = QUIET.test(pathname)
  // Nunca encima de otra hoja ni de la guía: se espera a que no haya nada
  useEffect(() => {
    if (shown || !next || quiet) return
    const timer = setInterval(() => { if (!document.querySelector(BUSY)) setShown(next) }, 400)
    return () => clearInterval(timer)
  }, [shown, next, quiet])

  if (!shown) return null
  const close = () => { setQueue((q) => q.filter((r) => r.id !== shown.id)); setShown(null) }
  if (shown.userId !== me) return <ManageSheet request={shown} onClose={close} onDone={close} />

  const yes = shown.state === 'aceptada'
  const seen = (to?: string) => {
    void seenManageRequest(shown.id)
    close()
    if (to) void navigate(to)
  }
  return (
    <Sheet title={yes ? `Ya llevas ${shown.site}` : shown.site} onClose={() => seen()}>
      <p>{yes ? 'Te han aceptado. Ya puedes montar y cambiar sus paredes.' : 'No te han aceptado. Tu cuenta sigue igual. Si crees que es un error, habla con quien lleva el rocódromo.'}</p>
      <div className="sheet-actions">
        <button type="button" onClick={() => seen(yes ? `/admin/paredes/${shown.siteId}` : '/elegir-cuenta?rocodromo')}>{yes ? 'Ver mi rocódromo' : 'Elegir otro rocódromo'}</button>
        <button type="button" className="link" onClick={() => seen()}>Ahora no</button>
      </div>
    </Sheet>
  )
}
