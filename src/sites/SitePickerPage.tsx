import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { setCurrentSite, siteWalls } from '../data/currentSite.ts'
import { distanceKm, locate, type Position } from '../lib/location.ts'
import { leaveWalls, listMyAccess, listSites, redeemWallCode, type Site } from '../data/sites.ts'
import { listPublishedWalls, type PublishedWall } from '../data/wallsApi.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { TabBar } from '../ui/TabBar.tsx'

const SiteMap = lazy(() => import('../admin/SiteMap.tsx'))
const VIEWS = [['mine', 'Mis sitios'], ['all', 'Todos'], ['map', 'Mapa']] as const
type View = (typeof VIEWS)[number][0]

/** `/rocodromo`: elegir el sitio que se ve y meter códigos de pared */
export function SitePickerPage() {
  const userId = useAuth().profile!.id
  const basic = useBasic()
  const navigate = useNavigate()
  const [data, setData] = useState<{ sites: Site[]; walls: PublishedWall[]; access: string[] } | null>(null)
  const [view, setView] = useState<View>('mine')
  const [asking, setAsking] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [me, setMe] = useState<Position | null>(null)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => Promise.all([listSites(), listPublishedWalls(), listMyAccess(userId)])
    .then(([sites, walls, access]) => setData({ sites, walls, access }))
    .catch(() => setError('No se pudieron cargar los sitios')), [userId])
  useEffect(() => { void reload() }, [reload])

  const sites = data?.sites.filter((s) => s.status === 'aprobado') ?? []
  const walls = data?.walls ?? []
  const current = siteWalls(walls)[0]?.site_id
  const entered = (s: Site) => walls.filter((w) => w.site_id === s.id && data?.access.includes(w.id)).map((w) => w.id)
  /** Se puede ver: tiene alguna pared a la vista (la base solo enseña las permitidas) */
  const open = (s: Site) => walls.some((w) => w.site_id === s.id)
  const mine = sites.filter((s) => entered(s).length > 0 || s.id === current)

  const km = (s: Site) => (me && s.lat !== null && s.lng !== null ? distanceKm(me, { lat: s.lat, lng: s.lng }) : null)
  const list = view === 'mine' ? mine : me ? [...sites].sort((a, b) => (km(a) ?? Infinity) - (km(b) ?? Infinity)) : sites
  const far = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace('.', ',')} km`)

  async function near() {
    setLocating(true)
    setError(null)
    try {
      setMe(await locate())
      setView('all')
      if (sites.every((s) => s.lat === null)) setError('Ningún sitio tiene su ubicación puesta todavía')
    } catch (err) {
      setError((err as Error).message)
    }
    setLocating(false)
  }

  function choose(s: Site) {
    if (!open(s)) return setAsking(s.name)
    setCurrentSite(s.id)
    void navigate('/')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const found = await redeemWallCode(code)
      if (!found) return setError('Ese código no es de ninguna pared')
      setCurrentSite(found.site_id)
      void navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  async function leave(s: Site) {
    if (!window.confirm(`¿Quitar «${s.name}» de tus sitios? Para volver te hará falta su código.`)) return
    try {
      await leaveWalls(userId, entered(s))
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    }
  }

  const closeSheet = () => { setAsking(null); setCode(''); setError(null) }

  return (
    <main className="narrow sitios">
      <p><Link to="/">← Bloques</Link></p>
      <h1>Tu rocódromo</h1>
      <div className="seg" role="group" aria-label="Ver">
        {VIEWS.map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>)}
      </div>
      <button type="button" onClick={() => setAsking('')}>🔒 Tengo un código</button>
      <button type="button" className="secondary" disabled={locating} onClick={() => void near()}>{locating ? 'Buscando…' : '📍 Usar mi ubicación'}</button>
      {data === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {error && asking === null && <p role="alert" className="error">{error}</p>}
      {view === 'map' ? (
        <Suspense fallback={<p className="muted" aria-busy="true">Cargando el mapa…</p>}>
          <SiteMap markers={sites.flatMap((s) => (s.lat === null || s.lng === null ? [] : [{ lat: s.lat, lng: s.lng, label: s.name, onTap: () => choose(s) }]))} />
        </Suspense>
      ) : (
        <ul className="grupo">
          {list.map((s) => (
            <li key={s.id} className="folder-row">
              <button type="button" className="site-row" aria-current={s.id === current || undefined} onClick={() => choose(s)}>
                <span aria-hidden="true">{s.kind === 'calle' ? '🧱' : '🏢'}</span>
                <span className="txt">{s.name}<small>{s.id === current ? 'Estás aquí' : open(s) ? 'Disponible' : 'Hace falta su código'}{km(s) !== null && ` · a ${far(km(s)!)}`}</small></span>
                <span className="vis-tag">{s.is_private ? '🔒' : 'Público'}</span>
              </button>
              {view === 'mine' && s.is_private && entered(s).length > 0 && (
                <button type="button" className="link danger" aria-label={`Quitar ${s.name}`} onClick={() => void leave(s)}>Quitar</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {asking !== null && (
        <Sheet title={asking ? `Código de ${asking}` : 'Tengo un código'} onClose={closeSheet}>
          {basic ? (
            <form onSubmit={submit}>
              <label>Código de la pared
                <input inputMode="numeric" autoComplete="off" required maxLength={6} pattern="[0-9]{6}" placeholder="6 cifras"
                  value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              </label>
              <p className="muted">Está en el cartel de la pared.</p>
              {error && <p role="alert" className="error">{error}</p>}
              <div className="sheet-actions"><button type="submit" disabled={busy || code.length < 6}>Entrar</button></div>
            </form>
          ) : (
            <>
              <p>Para entrar en paredes privadas hace falta la Básica.</p>
              <div className="sheet-actions"><button type="button" onClick={closeSheet}>Entendido</button></div>
            </>
          )}
        </Sheet>
      )}
      <TabBar />
    </main>
  )
}
