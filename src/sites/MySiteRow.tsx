import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useMySites } from '../auth/useMySites.ts'
import { requestStates } from '../data/siteRequests.ts'
import { SiteIcon } from '../ui/SiteIcon.tsx'
import { usePaidOn } from '../auth/usePaid.ts'
import { listManageRequests, type ManageRequest } from '../data/manageRequests.ts'

type States = Awaited<ReturnType<typeof requestStates>>

/** «1 espera otra foto · 3 en revisión»; cuando ya no queda ninguna en marcha, cómo acabaron */
function summary(list: States): string {
  const say = (state: string, one: string, many = one) => {
    const n = list.filter((r) => r.state === state).length
    return n ? `${n} ${n === 1 ? one : many}` : ''
  }
  return [say('cambios', 'espera otra foto', 'esperan otra foto'), say('pendiente', 'en revisión')].filter(Boolean).join(' · ')
    || [say('aprobado', 'aprobado', 'aprobados'), say('rechazado', 'sin aprobar')].filter(Boolean).join(' · ')
}

/** Las filas del Perfil para quien lleva algún rocódromo, los ha pedido o quiere pedir uno */
export function MySiteRow({ userId }: { userId: string }) {
  const { sites } = useMySites()
  const [asked, setAsked] = useState<States>([])
  useEffect(() => {
    let alive = true
    requestStates(userId).then((list) => { if (alive) setAsked(list) }, () => {})
    return () => { alive = false }
  }, [userId])

  const paid = usePaidOn()
  const [managing, setManaging] = useState<ManageRequest[]>([])
  useEffect(() => {
    if (paid) listManageRequests().then((all) => setManaging(all.filter((r) => r.userId === userId && r.state === 'pendiente')), () => {})
  }, [paid, userId])

  const rows = [
    ...managing.map((r) => ({ to: `/mi-rocodromo/${r.siteId}`, name: r.site, hint: 'Esperando a que te acepten' })),
    ...(sites ?? []).map((s) => (s.active ? { to: `/admin/paredes/${s.id}`, name: s.name, hint: 'Paredes, códigos y personas' }
      : { to: `/mi-rocodromo/${asked.find((r) => r.siteId === s.id)?.id ?? s.id}`, name: s.name, hint: 'Falta tu suscripción de administrador' })),
    { to: '/mi-rocodromo', ...(asked.length ? { name: 'Rocódromos pedidos', hint: summary(asked) } : { name: 'Pedir un rocódromo', hint: 'Para que lo añadamos a la app' }) },
  ]
  return rows.map((r) => (
    <Link key={r.to} className="menu-link" to={r.to}>
      <span className="ico acc"><SiteIcon /></span>
      <span className="txt">{r.name}<small>{r.hint}</small></span><b className="chev" aria-hidden="true">›</b>
    </Link>
  ))
}
