import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useMySites } from '../auth/useMySites.ts'
import { myRequest, type RequestState } from '../data/siteRequests.ts'

const STATE: Partial<Record<RequestState, string>> = { pendiente: 'En revisión', cambios: 'Hacen falta otras fotos', aprobado: 'Aprobado: falta tu suscripción' }

/** La fila del Perfil para quien lleva un rocódromo, lo ha pedido o quiere pedirlo */
export function MySiteRow({ userId }: { userId: string }) {
  const { sites } = useMySites()
  const [request, setRequest] = useState<{ name: string; state: RequestState; siteId: string | null } | null>(null)
  useEffect(() => {
    let alive = true
    myRequest(userId).then((r) => { if (alive) setRequest(r) }, () => {})
    return () => { alive = false }
  }, [userId])

  const active = sites?.filter((s) => s.active) ?? []
  const lost = request?.state === 'aprobado' && !sites?.some((s) => s.id === request.siteId)
  const waiting = request && STATE[request.state] && !lost ? { name: request.name, hint: STATE[request.state]! } : sites?.[0] ? { name: sites[0].name, hint: STATE.aprobado! } : null
  const asked = request?.state === 'pendiente' || request?.state === 'cambios'
  const hint = request?.state === 'rechazado' ? 'Tu solicitud no se aprobó' : 'Pide que lo añadamos a la app'
  const rows = [
    ...active.map((s) => ({ to: `/admin/paredes/${s.id}`, name: s.name, hint: 'Paredes, códigos y personas' })),
    active.length && !asked ? { to: '/mi-rocodromo?otro', name: '¿Llevas otro rocódromo?', hint } : { to: '/mi-rocodromo', ...(waiting ?? { name: '¿Llevas un rocódromo?', hint }) },
  ]
  return rows.map((r) => (
    <Link key={r.to} className="menu-link" to={r.to}>
      <span className="ico acc"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V6l8-3 8 3v15M9 21v-5h6v5M9 9h.01M15 9h.01M9 12.5h.01M15 12.5h.01" /></svg></span>
      <span className="txt">{r.name}<small>{r.hint}</small></span><b className="chev" aria-hidden="true">›</b>
    </Link>
  ))
}
