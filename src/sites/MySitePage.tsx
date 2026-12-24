import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { usePaid } from '../auth/usePaid.ts'
import { listMySites, type MySite } from '../data/siteAdmin.ts'
import { asksManager, getRequest, listMyRequests, sitesInApp, type MyRequest } from '../data/siteRequests.ts'
import { getPlans, listPlanRequests, paidAccounts } from '../data/subscriptions.ts'
import { listManageRequests } from '../data/manageRequests.ts'
import { ManageView } from './ManageView.tsx'
import { shortDay } from '../lib/today.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { SiteIcon } from '../ui/SiteIcon.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { MyRequestView } from './MyRequestView.tsx'
import { SiteRequestForm } from './SiteRequestForm.tsx'

/** Carga los datos de una pantalla; si falla, deja reintentar */
function useLoad<T>(ask: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const reload = useCallback(() => ask().then((d) => { setData(d); setFailed(null) }, (e: Error) => setFailed(e.message)), [ask])
  useEffect(() => { void reload() }, [reload])
  const wait = failed ? <><p role="alert" className="error">{failed}</p><button type="button" onClick={() => void reload()}>Reintentar</button></>
    : data ? null : <p className="muted" aria-busy="true">Cargando…</p>
  return { data, wait, reload }
}

const Page = ({ back, children }: { back: { to: string; label: string }; children: ReactNode }) => (
  <main className="narrow sitios mi-sitio">
    <div className="nav-top"><BackLink {...back} /></div>
    {children}
    <TabBar />
  </main>
)
const PROFILE = { to: '/perfil', label: 'Perfil' }
const LIST = { to: '/mi-rocodromo', label: 'Pedidos' }

/** `/mi-rocodromo`: los rocódromos que ha pedido esta persona, cada uno por su cuenta. `/nuevo` pide otro y `/:id` enseña uno. */
export function MySitePage() {
  const { id } = useParams()
  return id && id !== 'nuevo' ? <OneRequest key={id} id={id} /> : <Requests key={id ?? ''} asking={id === 'nuevo'} />
}

const join = (list: number[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list.at(-1)}`)
const wrong = (bad: number[]) => (bad.length === 0 ? 'Hacen falta otras fotos' : bad.length === 1 ? `La foto ${bad[0]} no sirve` : `Las fotos ${join(bad)} no sirven`)

function hintOf(r: MyRequest, mine: MySite | undefined): string {
  if (r.state === 'cambios') return wrong(r.bad)
  if (r.state === 'pendiente') return `Enviado el ${shortDay(r.createdAt)}`
  if (r.state === 'rechazado') return r.note ?? ''
  if (!r.siteId) return 'Ya no está en la app'
  return mine ? 'Lo llevas tú' : r.inApp ? 'Ya está en la app' : 'Falta montar su pared'
}

function NeedsBasic() {
  const paid = usePaid()
  return (
    <div className="empty">
      <h2>Hace falta la Básica</h2>
      <p>{paid ? 'Pídela desde tu suscripción.' : 'Pídesela a quien administra la app: ahora no cuesta nada.'}</p>
      <Link className="button" to="/perfil/cuenta">Ver mi suscripción</Link>
    </div>
  )
}

const SECTIONS = [['cambios', 'Te toca a ti'], ['pendiente', 'En revisión'], ['aprobado', 'Aprobados'], ['rechazado', 'No aprobados']] as const

function Requests({ asking }: { asking: boolean }) {
  const { id: userId, is_admin: admin } = useAuth().profile!
  const navigate = useNavigate()
  const { data, wait, reload } = useLoad(useCallback(async () => {
    // Si no se sabe si hay que preguntar, no se pregunta: la base decide igualmente
    const [list, sites, plans, asks] = await Promise.all([listMyRequests(userId), listMySites(userId), getPlans(userId), asksManager().catch(() => false)])
    // Quien eligió «Administrador» y no estaba su rocódromo puede pedirlo sin tener aún la Básica
    const basic = admin || plans.length > 0 || (await Promise.resolve().then(() => listPlanRequests(userId)).catch(() => [])).some((r) => r.plan === 'sitio')
    return { list, sites, basic, lacksPlan: !admin && !plans.includes('sitio'), asks }
  }, [userId, admin]))

  if (!data) return <Page back={PROFILE}>{asking && <h1>Pedir un rocódromo</h1>}{wait}</Page>
  if (asking || data.list.length === 0) {
    return (
      <Page back={data.list.length ? LIST : PROFILE}>
        <h1>Pedir un rocódromo</h1>
        {data.basic ? (
          <SiteRequestForm userId={userId} asks={data.asks} lacksPlan={data.lacksPlan} onSent={async () => { if (asking) await navigate('/mi-rocodromo', { replace: true }); else await reload() }} />
        ) : (
          <NeedsBasic />
        )}
      </Page>
    )
  }
  return (
    <Page back={PROFILE}>
      <h1>Rocódromos pedidos</h1>
      <Link className="button ancho" to="/mi-rocodromo/nuevo">Pedir otro rocódromo</Link>
      {SECTIONS.map(([state, title]) => {
        const rows = data.list.filter((r) => r.state === state)
        return rows.length > 0 && (
          <Fragment key={state}>
            <h2 className="sec-t" aria-label={`${title} ${rows.length}`}>{title} <b>{rows.length}</b></h2>
            <ul className={state === 'cambios' ? 'grupo pedidos toca' : 'grupo pedidos'} aria-label={title}>
              {rows.map((r) => {
                const mine = data.sites.find((s) => s.id === r.siteId)
                return (
                  <li key={r.id}>
                    <Link className="rowlink" to={mine?.active ? `/admin/paredes/${mine.id}` : `/mi-rocodromo/${r.id}`}>
                      {r.thumb ? <img className="w-mini" src={r.thumb} alt="" /> : <span className="hueco"><SiteIcon /></span>}
                      <span className="txt">{r.name}<small>{hintOf(r, mine)}</small></span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Fragment>
        )
      })}
    </Page>
  )
}

/** Una solicitud, o un rocódromo que se lleva por invitación y al que le falta la suscripción (`id` es entonces el del sitio) */
function OneRequest({ id }: { id: string }) {
  const userId = useAuth().profile!.id
  const { data, wait, reload } = useLoad(useCallback(async () => {
    const [found, sites, plans, asks] = await Promise.all([getRequest(id), listMySites(userId), getPlans(userId), asksManager().catch(() => false)])
    const request = found?.userId === userId ? found : null
    const mine = sites.find((s) => s.id === (request ? request.siteId : id))
    const inApp = request?.state === 'aprobado' && !mine && request.siteId !== null && (await sitesInApp()).has(request.siteId)
    // Con el cobro encendido puede ser, en vez de eso, lo pedido para llevar un rocódromo que ya está
    const manage = !request && !mine && await Promise.resolve().then(() => paidAccounts()).catch(() => false)
      ? (await listManageRequests()).filter((r) => r.userId === userId && (r.siteId === id || r.id === id) && r.state !== 'aceptada').at(-1) : undefined
    return { request, mine, inApp, manage, plan: plans.includes('sitio'), asks }
  }, [id, userId]))

  if (!data) return <Page back={LIST}>{wait}</Page>
  const { request, mine } = data
  if (mine?.active) return <Navigate to={`/admin/paredes/${mine.id}`} replace />
  if (data.manage) return <ManageView request={data.manage} />
  if (!request && !mine) return <Page back={LIST}><h1>Solicitud</h1><p className="muted">Esta solicitud ya no está.</p></Page>
  return (
    <Page back={request ? LIST : PROFILE}>
      <MyRequestView request={request} site={mine} inApp={data.inApp} plan={data.plan} asks={data.asks} onChange={reload} />
    </Page>
  )
}
