import { useCallback, useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listMySites, type MySite } from '../data/siteAdmin.ts'
import { myRequest, replacePhoto, withdrawRequest, type RequestPhoto, type SiteRequest } from '../data/siteRequests.ts'
import { getPlans } from '../data/subscriptions.ts'
import { requestPhoto } from '../lib/image/requestPhoto.ts'
import { ask } from '../ui/ask.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { PhotoGrid } from '../ui/PhotoGrid.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { SiteRequestForm } from './SiteRequestForm.tsx'

const day = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
/** Lo que marca quien revisa, contado a quien hizo la foto */
const ISSUES: Record<string, string> = { Movida: 'Sale movida', Torcida: 'Sale torcida', Oscura: 'Sale oscura' }
const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`)

const Lane = ({ title, hint, tag, tone }: { title: string; hint: string; tag: string; tone: string }) => (
  <li><span className="switch-row"><span className="txt">{title}<small>{hint}</small></span><span className={`vis-tag ${tone}`}>{tag}</span></span></li>
)

type Data = { request: SiteRequest | null; sites: MySite[]; plan: boolean }

/** `/mi-rocodromo`: pedir el rocódromo que se lleva y ver cómo va. Son dos carriles: el rocódromo y la suscripción. */
export function MySitePage() {
  const userId = useAuth().profile!.id
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [again, setAgain] = useState(false)

  const reload = useCallback(() => Promise.all([myRequest(userId), listMySites(userId), getPlans(userId)])
    .then(([request, sites, plans]) => { setData({ request, sites, plan: plans.includes('sitio') }); setFailed(null); setAgain(false) }, (e: Error) => setFailed(e.message)), [userId])
  useEffect(() => { void reload() }, [reload])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const active = data?.sites.find((s) => s.active)
  const asked = data?.request?.state === 'pendiente' || data?.request?.state === 'cambios'
  // Con uno ya en marcha se viene a pedir otro (`?otro`) o a ver cómo va
  const another = useSearchParams()[0].has('otro') && active !== undefined
  if (active && !asked && !another) return <Navigate to={`/admin/paredes/${active.id}`} replace />

  // Aprobada, pero ya no lo lleva (o se borró el sitio): puede volver a pedir
  const last = data?.request ?? null
  const request = last?.state === 'aprobado' && (another || !data!.sites.some((s) => s.id === last.siteId)) ? null : last
  // Quien entró con un enlace lleva el rocódromo sin haberlo pedido
  const given = asked || another ? undefined : data?.sites[0]
  const rejected = request?.state === 'rechazado' && !given && !again
  const shown = given ? { name: given.name, state: 'aprobado' as const } : request && request.state !== 'rechazado' ? request : null
  const bad = request?.state === 'cambios' ? request.photos.filter((p) => p.issue) : []

  async function change(p: RequestPhoto, file: File | undefined) {
    if (file) await run(async () => replacePhoto(request!, p.path, await requestPhoto(file)))
  }

  return (
    <main className="narrow sitios mi-sitio">
      <div className="nav-top"><BackLink to="/perfil" label="Perfil" /></div>
      <h1>{shown?.name ?? 'Tu rocódromo'}</h1>
      {!data && !failed && <p className="muted" aria-busy="true">Cargando…</p>}
      {failed && <><p role="alert" className="error">{failed}</p><button type="button" onClick={() => void reload()}>Reintentar</button></>}

      {data && !shown && !rejected && <SiteRequestForm userId={userId} onSent={reload} />}

      {rejected && (
        <>
          <div className="card"><strong>Tu solicitud no se aprobó</strong><p className="muted">{request!.note}</p></div>
          <button type="button" className="ancho" onClick={() => setAgain(true)}>Pedir otra vez</button>
        </>
      )}

      {shown && (
        <>
          {request && request.state !== 'rechazado' && (
            <p className="muted">{request.kind === 'calle' ? 'Muro callejero' : 'Rocódromo'} · {request.state === 'aprobado' && request.decidedAt ? `aprobado el ${day(request.decidedAt)}` : `enviado el ${day(request.createdAt)}`}</p>
          )}
          <h2 className="grupo-titulo" id="como-va">Cómo va</h2>
          <ul className="grupo estado" aria-labelledby="como-va">
            {shown.state === 'aprobado' ? <Lane title="Tu rocódromo" hint="Sitio y fotos correctos" tag="Aprobado" tone="ok" />
              : shown.state === 'cambios' ? <Lane title="Tu rocódromo" hint="Hacen falta otras fotos" tag="Te toca a ti" tone="priv" />
                : <Lane title="Tu rocódromo" hint="Estamos mirando el sitio y las fotos" tag="En revisión" tone="priv" />}
            <Lane title="Tu suscripción" hint="La de administrador va aparte" {...(data?.plan ? { tag: 'Activa', tone: 'ok' } : shown.state === 'aprobado' ? { tag: 'Falta', tone: 'priv' } : { tag: 'Sin activar', tone: '' })} />
          </ul>
          {shown.state === 'aprobado' && (
            <div className="card"><strong>Ya casi está</strong><p className="muted">Cuando se active tu suscripción de administrador podrás crear las paredes. Hasta entonces no lo ve nadie más.</p></div>
          )}
          {shown.state === 'pendiente' && <p className="muted">Podrás crear las paredes cuando estén las dos cosas.</p>}
          {bad.map((p) => (
            <div key={p.path} className="card"><strong>La foto {p.position} no sirve</strong>
              <p className="muted">{sentence(ISSUES[p.issue!] ?? p.issue!)} {sentence(request!.note ?? 'Hazla de frente, sin flash y con toda la cara dentro')}</p></div>
          ))}
          {request && shown.state !== 'aprobado' && (
            <>
              <h2 className="sec-t">Tus fotos <b>{request.photos.length}</b></h2>
              <PhotoGrid label="Tus fotos" numbered={bad.length > 0} photos={request.photos.map((p) => ({ id: p.path, src: p.url, bad: Boolean(p.issue) }))} />
              {bad.map((p) => (
                <label key={p.path} className="button ancho" aria-disabled={busy || undefined}>
                  {busy ? 'Subiendo la foto…' : `Cambiar la foto ${p.position}`}
                  <input type="file" accept="image/*" className="sr-only" disabled={busy} aria-label={`Cambiar la foto ${p.position}`} onChange={(e) => { void change(p, e.target.files?.[0]); e.target.value = '' }} />
                </label>
              ))}
              {error && <p role="alert" className="error">{error}</p>}
              {bad.length === 0 && <button type="button" className="secondary ancho" disabled={busy}
                onClick={async () => { if (await ask('¿Retirar la solicitud? Se borran también las fotos.', 'Retirar')) void run(() => withdrawRequest(request.id)) }}>Retirar solicitud</button>}
            </>
          )}
        </>
      )}
      <TabBar />
    </main>
  )
}
