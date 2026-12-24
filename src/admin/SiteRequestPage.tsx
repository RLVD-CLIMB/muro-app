import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { createVersion, listVersions } from '../data/adminApi.ts'
import { listMembers, type Member } from '../data/members.ts'
import { approveRequest, askPhotos, asksManager, getRequest, rejectRequest, requestFiles, type SiteRequest } from '../data/siteRequests.ts'
import { listSites, type Site } from '../data/sites.ts'
import { listSubscriptions } from '../data/subscriptions.ts'
import { initials } from '../lib/initials.ts'
import { canRun, missingPlan, planNote, runNames } from '../lib/managers.ts'
import { planSummary, type Plan } from '../lib/plans.ts'
import { shortDay } from '../lib/today.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { PhotoGrid } from '../ui/PhotoGrid.tsx'
import { PhotoZoom } from '../ui/PhotoZoom.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { ManagersSheet, personOf } from './ManagersSheet.tsx'
import { PanelWizard } from './PanelWizard.tsx'
import { AskPhotosSheet, MountWallSheet, RejectSheet } from './RequestSheets.tsx'

const SiteMap = lazy(() => import('./SiteMap.tsx'))
const STATE = { pendiente: 'enviado', cambios: 'enviado', aprobado: 'aprobado', rechazado: 'rechazado' } as const

/** `/admin/solicitudes/:id`: mirar un rocódromo pedido, decidir y montar su pared con las fotos que mandaron */
export function SiteRequestPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { id: me = '', is_owner: owner } = useAuth().profile ?? {}
  const [request, setRequest] = useState<SiteRequest | null | undefined>(undefined)
  const [site, setSite] = useState<Site | null>(null)
  const [who, setWho] = useState<{ members: Member[]; plans: Map<string, Plan[]> } | null>(null)
  const [asks, setAsks] = useState<boolean | null>(null)
  const [chosen, setChosen] = useState<{ ids: string[]; withPlan: string[]; activate: boolean } | null>(null)
  const [at, setAt] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [sheet, setSheet] = useState<'otras' | 'montar' | 'rechazar' | 'lleva' | null>(null)
  const [mounting, setMounting] = useState<{ versionId: string; files: File[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => getRequest(id).then((r) => { setRequest(r); setError(null) }, (e: Error) => setError(e.message)), [id])
  useEffect(() => { void load() }, [load])
  useEffect(() => { asksManager().then(setAsks, () => {}) }, [])
  const siteId = request?.siteId
  const userId = request?.userId
  // Lo que acompaña: si algo falla, las fotos se pueden revisar igual
  useEffect(() => {
    if (siteId) listSites().then((all) => setSite(all.find((s) => s.id === siteId) ?? null), () => {})
    if (userId) Promise.all([listMembers(), listSubscriptions()]).then(([members, plans]) => setWho({ members, plans }), () => {})
  }, [siteId, userId])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const close = () => { if (!busy) { setSheet(null); setError(null) } }
  const open = (s: typeof sheet) => { setError(null); setSheet(s) }
  const folder = `/admin/paredes/${siteId}`

  if (mounting) {
    return (
      <main className="full">
        <PanelWizard versionId={mounting.versionId} startPosition={1} initialFiles={mounting.files} onDone={() => navigate(folder)} onCancel={() => navigate(folder)} />
      </main>
    )
  }

  const asker = who?.members.find((m) => m.id === userId)
  const name = asker?.name ?? 'Quien lo pide'
  const photo = request?.photos[at] ?? request?.photos[0]
  const n = photo ? request!.photos.indexOf(photo) + 1 : 0
  const waiting = request?.state === 'cambios' ? request.photos.filter((p) => p.issue) : []
  const says = asks === true && request?.runsIt === true
  // La misma regla que la base: quien lo pide si ya es administrador y no ha dicho que no; si no, el principal. Sin saberlo todo, decide ella
  const usual = who && asks !== null ? [asker && canRun(personOf(asker, who.plans)) && (says || !asks) ? asker.id : me] : null
  const managers = chosen ?? (usual && { ids: usual, withPlan: [], activate: true })
  const people = who && managers ? managers.ids.flatMap((x) => who.members.filter((m) => m.id === x)).map((m) => personOf(m, who.plans)) : []
  const missing = missingPlan(people)
  const open_ = request?.state === 'pendiente' || request?.state === 'cambios'

  return (
    <main className="narrow solicitud">
      <div className="nav-top"><BackLink to="/admin" label="Administración" /></div>
      <h1>{request?.name ?? 'Solicitud'}</h1>
      {request === undefined && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {request === undefined && error && <><p role="alert" className="error">{error}</p><button type="button" onClick={() => void load()}>Reintentar</button></>}
      {request === null && <p className="muted">{owner ? 'Esta solicitud ya no está: se retiró o ya se resolvió.' : 'Solo la revisa el administrador principal.'}</p>}
      {request && (
        <>
          <p className="muted">{request.kind === 'calle' ? 'Muro callejero' : 'Rocódromo'} · {STATE[request.state]} el {shortDay(request.state === 'aprobado' || request.state === 'rechazado' ? request.decidedAt ?? request.createdAt : request.createdAt)}</p>
          {waiting.length > 0 && <p role="status" className="muted">Esperando {waiting.length === 1 ? 'otra foto' : 'otras fotos:'} {waiting.map((p) => p.position).join(', ')}.</p>}
          {photo && (
            <>
              <button type="button" className="foto-grande" aria-label={`Ampliar la foto ${n}`} onClick={() => setZoom(true)}><img src={photo.url} alt="" /><span>{n} de {request.photos.length}</span></button>
              {request.photos.length > 1 && <PhotoGrid small label="Fotos" photos={request.photos.map((p) => ({ id: p.path, src: p.url }))} selected={new Set([photo.path])} onSelect={(path) => setAt(request.photos.findIndex((p) => p.path === path))} />}
              {siteId && <button type="button" className="secondary ancho" disabled={busy} onClick={() => open('montar')}>Montar la pared con estas fotos</button>}
            </>
          )}
          {site && site.lat !== null && site.lng !== null && (
            <>
              <h2 className="grupo-titulo">Dónde está</h2>
              <Suspense fallback={<p className="muted" aria-busy="true">Cargando el mapa…</p>}><SiteMap picked={{ lat: site.lat, lng: site.lng }} /></Suspense>
            </>
          )}
          {who && asker && (
            <>
              <h2 className="grupo-titulo" id="quien">Quién lo pide</h2>
              <ul className="rows ulist" aria-labelledby="quien">
                <li><span className="sel"><span className="av" aria-hidden="true">{initials(name)}</span><span><strong>{name}</strong><small>{says ? 'Dice que lo lleva' : `Desde el ${shortDay(asker.joinedAt)}`} · {planSummary(who.plans.get(asker.id) ?? [])}</small></span></span></li>
              </ul>
            </>
          )}
          {open_ && (
            <>
              {people.length > 0 && (
                <ul className="grupo lleva">
                  <li><button type="button" className="rowlink" disabled={busy} onClick={() => open('lleva')}><span className="txt">Quién lo llevará<small>{runNames(people, { me })}</small></span></button></li>
                </ul>
              )}
              {missing.length > 0 && (managers!.activate ? <p className="muted">Al aprobar se activa la suscripción de {runNames(missing, { me })}.</p> : <p className="error">{planNote(missing)}</p>)}
              {error && !sheet && <p role="alert" className="error">{error}</p>}
              <button type="button" className="ancho" disabled={busy} onClick={async () => { if (await run(() => approveRequest(id, managers ? { managers: managers.ids, withPlan: managers.withPlan } : undefined))) navigate(folder) }}>Aprobar rocódromo</button>
              <div className="dual-actions">
                <button type="button" className="secondary" disabled={busy} onClick={() => open('otras')}>Pedir otras fotos</button>
                <button type="button" className="secondary danger" disabled={busy} onClick={() => open('rechazar')}>Rechazar</button>
              </div>
            </>
          )}
        </>
      )}

      {zoom && photo?.url && <PhotoZoom src={photo.url} label={`Foto ${n}`} onClose={() => setZoom(false)} />}
      {request && sheet === 'otras' && (
        <AskPhotosSheet request={request} who={name} busy={busy} error={error} onClose={close}
          onSend={async (issues, note) => { if (await run(() => askPhotos(id, issues, note))) { setSheet(null); await load() } }} />
      )}
      {who && managers && sheet === 'lleva' && (
        <ManagersSheet title="¿Quién lo llevará?" members={who.members} plans={who.plans} me={me} current={managers.ids} activate={managers.activate}
          asked={userId ? { id: userId, text: says ? 'Dice que lo lleva' : 'Lo ha pedido' } : undefined} busy={busy} error={error} onClose={close} onSave={(x) => { setChosen(x); setSheet(null) }} />
      )}
      {request && sheet === 'montar' && (
        <MountWallSheet request={request} busy={busy} error={error} onClose={close}
          onStart={(wall, paths) => void run(async () => {
            // Primero las fotos: si no llegan, no queda una pared vacía
            const files = await requestFiles(paths)
            // Si se dejó a medias, se sigue con esa pared vacía
            const started = (await listVersions()).find((v) => v.site_id === siteId && !v.published_at && v.panels.length === 0 && v.name === wall.trim())
            const version = started ?? await createVersion(wall, siteId!, site?.is_private ?? true)
            setMounting({ versionId: version.id, files })
          })} />
      )}
      {sheet === 'rechazar' && (
        <RejectSheet who={name} busy={busy} error={error} onClose={close} onSend={async (note) => { if (await run(() => rejectRequest(id, note))) navigate('/admin') }} />
      )}
      <TabBar />
    </main>
  )
}
