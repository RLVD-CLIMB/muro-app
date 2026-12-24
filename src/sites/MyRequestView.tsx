import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { MySite } from '../data/siteAdmin.ts'
import { replacePhoto, withdrawRequest, type RequestPhoto, type SiteRequest } from '../data/siteRequests.ts'
import { requestPhoto } from '../lib/image/requestPhoto.ts'
import { shortDay } from '../lib/today.ts'
import { ask } from '../ui/ask.ts'
import { PhotoGrid } from '../ui/PhotoGrid.tsx'
import { PlanNotice } from './PlanNotice.tsx'

/** Lo que marca quien revisa, contado a quien hizo la foto */
const ISSUES: Record<string, string> = { Movida: 'Sale movida', Torcida: 'Sale torcida', Oscura: 'Sale oscura' }
const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`)

const Lane = ({ title, hint, tag, tone }: { title: string; hint: string; tag: string; tone: string }) => (
  <li><span className="switch-row"><span className="txt">{title}<small>{hint}</small></span><span className={`vis-tag ${tone}`}>{tag}</span></span></li>
)
const STATES = {
  pendiente: { hint: 'Estamos mirando el sitio y las fotos', tag: 'En revisión', tone: 'priv' },
  cambios: { hint: 'Hacen falta otras fotos', tag: 'Te toca a ti', tone: 'priv' },
  aprobado: { hint: 'Sitio y fotos correctos', tag: 'Aprobada', tone: 'ok' },
}
const Note = ({ title, children }: { title: string; children?: string }) => <div className="card"><strong>{title}</strong>{children && <p className="muted">{children}</p>}</div>

type Props = {
  /** `null` si lo lleva por invitación, sin haberlo pedido */
  request: SiteRequest | null
  /** El sitio, si lo lleva esta persona */
  site?: MySite
  inApp: boolean
  plan: boolean
  asks: boolean
  onChange: () => Promise<unknown>
}

/** Cómo va un rocódromo. Quien lo va a llevar ve dos carriles: el rocódromo y su suscripción. */
export function MyRequestView({ request, site, inApp, plan, asks, onChange }: Props) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const state = request?.state ?? 'aprobado'
  const open = state === 'pendiente' || state === 'cambios'
  const runs = site !== undefined || (open && asks && request!.runsIt)
  const bad = state === 'cambios' ? request!.photos.filter((p) => p.issue) : []

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const change = (p: RequestPhoto, file: File | undefined) => file && run(async () => { await replacePhoto(request!, p.path, await requestPhoto(file)); await onChange() })
  async function withdraw() {
    if (!await ask('¿Retirar la solicitud? Se borran también las fotos.', 'Retirar')) return
    await run(async () => { await withdrawRequest(request!.id); await navigate('/mi-rocodromo', { replace: true }) })
  }

  return (
    <>
      <h1>{request?.name ?? site!.name}</h1>
      {state === 'rechazado' ? (
        <>
          <Note title="Tu solicitud no se aprobó">{request!.note ?? ''}</Note>
          <Link className="button ancho" to="/mi-rocodromo/nuevo">Pedir otra vez</Link>
        </>
      ) : (
        <>
          {request && <p className="muted">{request.kind === 'calle' ? 'Muro callejero' : 'Rocódromo'} · {state === 'aprobado' && request.decidedAt ? `aprobado el ${shortDay(request.decidedAt)}` : `enviado el ${shortDay(request.createdAt)}`}</p>}
          <h2 className="grupo-titulo" id="como-va">Cómo va</h2>
          <ul className="grupo estado" aria-labelledby="como-va">
            {request ? <Lane title="Tu solicitud" {...STATES[state]} /> : <Lane title="Tu rocódromo" {...STATES.aprobado} tag="Aprobado" />}
            {runs && <Lane title="Tu suscripción" hint="La de administrador va aparte" {...(plan ? { tag: 'Activa', tone: 'ok' } : open ? { tag: 'Sin activar', tone: '' } : { tag: 'Falta', tone: 'priv' })} />}
          </ul>
          {state === 'aprobado' && (site ? <PlanNotice mine off={<Note title="Ya casi está">Cuando se active tu suscripción de administrador podrás crear las paredes. Hasta entonces no lo ve nadie más.</Note>} />
            : !request!.siteId ? <Note title="Ya no está en la app" />
              : inApp ? <Note title="Ya está en la app">Su primera pared ya está montada.</Note>
                : <Note title="Ya casi está">Aparecerá en la app cuando su primera pared esté montada.</Note>)}
          {bad.map((p) => <Note key={p.path} title={`La foto ${p.position} no sirve`}>{`${sentence(ISSUES[p.issue!] ?? p.issue!)} ${sentence(request!.note ?? 'Hazla de frente, sin flash y con toda la cara dentro')}`}</Note>)}
          {open && (
            <>
              <h2 className="sec-t">Tus fotos <b>{request!.photos.length}</b></h2>
              <PhotoGrid label="Tus fotos" numbered={bad.length > 0} photos={request!.photos.map((p) => ({ id: p.path, src: p.url, bad: Boolean(p.issue) }))} />
              {bad.map((p) => (
                <label key={p.path} className="button ancho" aria-disabled={busy || undefined}>
                  {busy ? 'Subiendo la foto…' : `Cambiar la foto ${p.position}`}
                  <input type="file" accept="image/*" className="sr-only" disabled={busy} aria-label={`Cambiar la foto ${p.position}`} onChange={(e) => { void change(p, e.target.files?.[0]); e.target.value = '' }} />
                </label>
              ))}
              {error && <p role="alert" className="error">{error}</p>}
              {bad.length === 0 && <button type="button" className="secondary ancho" disabled={busy} onClick={() => void withdraw()}>Retirar solicitud</button>}
            </>
          )}
        </>
      )}
    </>
  )
}
