import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { listVersions, type VersionWithPanels } from '../data/adminApi.ts'
import { listBadgeDefs } from '../data/badges.ts'
import { listMembers, type Member } from '../data/members.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { codeRequired, loadInviteCode, rotateInviteCode, setCodeRequired } from '../data/profiles.ts'
import { listSiteAdmins } from '../data/siteAdmin.ts'
import { listOpenRequests, watchRequests, type SiteRequest } from '../data/siteRequests.ts'
import { listSites, type Site } from '../data/sites.ts'
import { listPlanRequests, listSubscriptions, paidAccounts, setPaidAccounts, type PlanRequest } from '../data/subscriptions.ts'
import { PLANS } from '../lib/plans.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { Switch } from '../ui/Switch.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { ask } from '../ui/ask.ts'
import { listManageRequests, managedSiteIds, type ManageRequest } from '../data/manageRequests.ts'
import { ManageSheet } from '../sites/ManageSheet.tsx'

/** Las que se ven de entrada en «Por hacer» */
const SHOWN = 3
const names = new Intl.ListFormat('es')
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const ICONS = {
  sitios: 'M4 21V5l8-2 8 4v14M4 21h16M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4',
  usuarios: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 7M18 15c3 .5 4 3 4 6',
  insignias: 'M12 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM8.5 13 7 22l5-3 5 3-1.5-9',
  puntos: 'M8 4h8v6a4 4 0 0 1-8 0ZM8 6H4c0 3 2 4 4 4M16 6h4c0 3-2 4-4 4M12 14v4M8 21h8',
  codigo: 'M14 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM9.8 14.2 4 20v1h4v-3h3v-3',
  candado: 'M6 11h12v9H6ZM8 11V8a4 4 0 0 1 8 0v3',
  pago: 'M3 6h18v12H3ZM3 10.5h18M7 14.5h3',
}
const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <span className="ico2"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg></span>
)

type Status = { versions?: VersionWithPanels[]; sites?: Site[]; members?: Pick<Member, 'id' | 'name' | 'isAdmin'>[]; requests?: SiteRequest[]; wanted?: PlanRequest[]; unpaid?: string[]; badges?: number; code?: string }

/** La portada de Administración: primero lo que espera algo del administrador y debajo lo que se gestiona. */
export function AdminPage() {
  const [s, setS] = useState<Status>({})
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  const todo = useRef<HTMLElement>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const { is_owner: owner = false, id: me } = useAuth().profile ?? {}
  const [needsCode, setNeedsCode] = useState<boolean | null>(null)
  const [paid, setPaid] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(false)
  // Quien pide llevar un rocódromo que aún no lleva nadie: lo acepta el principal
  const [manage, setManage] = useState<ManageRequest[]>([])
  const [answering, setAnswering] = useState<ManageRequest | null>(null)

  useEffect(() => {
    // Cada dato se pide aparte: si uno falla, el resto se ve igual
    const patch = (p: Status) => setS((old) => ({ ...old, ...p }))
    listVersions().then((versions) => patch({ versions })).catch(() => {})
    listSites().then((sites) => patch({ sites })).catch(() => {})
    listMembers().then((m) => patch({ members: m })).catch(() => {})
    listBadgeDefs().then((b) => patch({ badges: b.length })).catch(() => {})
    loadInviteCode().then((code) => patch({ code })).catch(() => {})
    codeRequired().then(setNeedsCode).catch(() => {})
    if (!owner) return
    paidAccounts().then(setPaid).catch(() => {})
    // El otro carril: llevan un rocódromo aprobado y les falta la suscripción
    Promise.all([listSiteAdmins(), listSubscriptions()]).then(([admins, plans]) =>
      patch({ unpaid: [...new Set(admins.map((a) => a.userId))].filter((u) => u !== me && !plans.get(u)?.includes('sitio')) })).catch(() => {})
  }, [owner, me])

  useEffect(() => {
    if (!owner) return
    const read = () => { listOpenRequests().then((requests) => setS((old) => ({ ...old, requests }))).catch(() => {}) }
    read()
    return watchRequests(read)
  }, [owner])

  useEffect(() => {
    if (!paid) return
    listPlanRequests().then((wanted) => setS((old) => ({ ...old, wanted })), () => {})
    Promise.all([listManageRequests(), managedSiteIds()]).then(([all, taken]) =>
      setManage(all.filter((r) => r.state === 'pendiente' && r.userId !== me && !taken.has(r.siteId))), () => {})
  }, [paid, me])

  /** Se ve ya cambiado; si no se guarda, vuelve atrás y lo dice */
  async function turn(next: boolean, show: (v: boolean) => void, save: (v: boolean) => Promise<void>) {
    show(next)
    setFailed(false)
    try { await save(next) } catch { show(!next); setFailed(true) }
  }
  async function toggleCode() {
    if (needsCode && !await ask('¿Dejar que cualquiera cree una cuenta sin código?', 'Dejar de pedirlo')) return
    await turn(!needsCode, setNeedsCode, setCodeRequired)
  }
  async function togglePaid() {
    if (!paid && !await ask('¿Activar las cuentas de pago? Todos podrán ver los planes y pedir el que les falte, y te llegará aquí. La app todavía no cobra: falta la pasarela de pago.', 'Activar')) return
    await turn(!paid, setPaid, setPaidAccounts)
  }

  async function renew() {
    if (!await ask('¿Cambiar el código? El código actual dejará de valer para entrar.', 'Cambiar código')) return
    try {
      const code = await rotateInviteCode()
      setS((old) => ({ ...old, code }))
      setNotice('Código cambiado')
    } catch {
      setNotice('No se pudo cambiar el código')
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(s.code!)
      setNotice('Código copiado')
    } catch {
      setNotice('No se pudo copiar: mantén pulsado el código para copiarlo')
    }
  }

  function showAll() {
    // Antes de que desaparezca el botón, el foco pasa a la primera de las nuevas
    flushSync(() => setAll(true))
    todo.current?.querySelectorAll<HTMLElement>('.pend > :is(a, button)')[SHOWN]?.focus()
  }

  const nameOf = (id: string) => s.members?.find((m) => m.id === id)?.name ?? 'alguien'
  const asks = paid ? s.wanted ?? [] : []
  // Quien ya ha pedido el plan sale una sola vez, y a un administrador no le hace falta
  const unpaid = (s.unpaid ?? []).filter((u) => !asks.some((r) => r.userId === u && r.plan === 'sitio') && !s.members?.find((m) => m.id === u)?.isAdmin)
  const asked = new Set(s.requests?.map((r) => r.siteId))
  const review = (name: string) => ({ name, action: 'Revisar', label: `Revisar ${name}` })
  const pending: { key: string; to?: string; open?: () => void; name: string; why: string; action: string; label: string }[] = [
    ...(s.requests ?? []).map((r) => ({ key: r.id, to: `/admin/solicitudes/${r.id}`, ...review(r.name), why: r.state === 'cambios' ? `Esperando otras fotos de ${nameOf(r.userId)}` : `Lo pide ${nameOf(r.userId)} · ${count(r.photos.length, 'foto', 'fotos')}` })),
    ...(paid ? manage : []).map((r) => ({ key: r.id, open: () => setAnswering(r), name: r.person, why: `Quiere llevar ${r.site}`, action: 'Revisar', label: `Revisar lo que pide ${r.person}` })),
    ...[...new Set(asks.map((r) => r.userId))].map((u) => {
      const list = asks.filter((r) => r.userId === u).map((r) => PLANS.find((p) => p.id === r.plan)!.name)
      return { key: `plan-${u}`, to: `/admin/usuarios?usuario=${u}`, name: nameOf(u), why: `${list.length === 1 ? 'Quiere el plan' : 'Quiere los planes'} ${names.format(list)}`, action: 'Activar', label: `Activar lo que pide ${nameOf(u)}` }
    }),
    ...unpaid.map((u) => ({ key: u, to: `/admin/usuarios?usuario=${u}`, name: nameOf(u), why: 'Rocódromo aprobado, sin suscripción', action: 'Activar', label: `Activar la suscripción de ${nameOf(u)}` })),
    ...(s.sites ?? []).filter((x) => x.status !== 'aprobado' && !asked.has(x.id)).map((x) => ({ key: x.id, to: `/admin/paredes/${x.id}`, ...review(x.name), why: 'Espera aprobación' })),
    ...(s.versions ?? []).filter((v) => !v.published_at).map((v) => ({ key: v.id, to: `/admin/paredes/${v.site_id}`, ...review(v.name), why: 'Pared sin publicar' })),
  ]
  const tiles = [
    { to: '/admin/paredes', icon: 'sitios', name: 'Sitios y paredes', value: [s.sites && count(s.sites.length, 'sitio', 'sitios'), s.versions && count(s.versions.length, 'pared', 'paredes')].filter(Boolean).join(' · ') },
    { to: '/admin/usuarios', icon: 'usuarios', name: 'Usuarios', value: s.members ? count(s.members.length, 'persona', 'personas') : '' },
    { to: '/admin/insignias', icon: 'insignias', name: 'Insignias', value: s.badges !== undefined ? count(s.badges, 'creada', 'creadas') : '' },
    { to: '/admin/puntos', icon: 'puntos', name: 'Puntos de la liga', value: 'Por grado' },
  ] as const

  return (
    <main className="narrow admin-home">
      <div className="nav-top"><BackLink to="/perfil" label="Perfil" name="Volver al perfil" /></div>
      <h1>Administración</h1>

      {pending.length > 0 && (
        <section aria-label="Por hacer" ref={todo}>
          <h2 className="grupo-titulo">Por hacer</h2>
          {(all ? pending : pending.slice(0, SHOWN)).map((p) => (
            <div key={p.key} className="pend">
              <span><strong>{p.name}</strong><small>{p.why}</small></span>
              {p.to ? <Link className="button" to={p.to} aria-label={p.label}>{p.action}</Link>
                : <button type="button" className="button" aria-label={p.label} onClick={p.open}>{p.action}</button>}
            </div>
          ))}
          {!all && pending.length > SHOWN && <button type="button" className="secondary ancho" onClick={showAll}>Ver {pending.length - SHOWN} más</button>}
        </section>
      )}

      <h2 className="grupo-titulo">Gestionar</h2>
      <nav className="admin-tiles" aria-label="Secciones de administración">
        {tiles.map((t) => (
          <Link key={t.to} to={t.to}><Icon name={t.icon} /><span>{t.name}</span><small>{t.value}</small></Link>
        ))}
      </nav>
      <ul className="grupo">
        <li>
          <button type="button" className="rowlink" onClick={() => { setNotice(null); setOpen(true) }}>
            <Icon name="codigo" /><span className="txt">Código de invitación<small>Para entrar en el grupo</small></span><span className="val">{s.code}</span>
          </button>
        </li>
        {owner && needsCode !== null && (
          <Switch icon={<Icon name="candado" />} label="Pedir código" name="Pedir código para registrarse" on={needsCode} disabled={false} onClick={toggleCode}
            hint={needsCode ? 'Solo entra quien tenga un código' : 'Cualquiera puede crear su cuenta'} />
        )}
        {owner && paid !== null && (
          <Switch icon={<Icon name="pago" />} label="Activar cuentas de pago" name="Activar cuentas de pago" on={paid} disabled={false} onClick={togglePaid}
            hint={paid ? 'Los planes se ven y se piden' : 'Nadie ve opciones de pago'} />
        )}
      </ul>
      {failed && <p role="alert" className="error">No se pudo guardar. Inténtalo de nuevo.</p>}

      {answering && (
        <ManageSheet request={answering} orphan onClose={() => setAnswering(null)}
          onDone={() => { setManage((old) => old.filter((r) => r.id !== answering.id)); setAnswering(null) }} />
      )}

      {open && (
        <Sheet title="Código de invitación" onClose={() => setOpen(false)}>
          <p className="sub">Quien se registra con él entra con la Básica y ve las paredes del rocódromo.</p>
          <div className="code-card">
            <b className="code wall-code">{s.code ?? '—'}</b>
            <div className="dual-actions">
              <button type="button" aria-label="Copiar código" disabled={!s.code} onClick={copy}>Copiar</button>
              <button type="button" className="secondary" disabled={!s.code} onClick={renew}>Cambiar código</button>
            </div>
          </div>
          {notice && <p role="status" className="muted">{notice}</p>}
          <div className="sheet-actions"><button type="button" className="secondary" onClick={() => setOpen(false)}>Cerrar</button></div>
        </Sheet>
      )}
      <TabBar />
    </main>
  )
}
