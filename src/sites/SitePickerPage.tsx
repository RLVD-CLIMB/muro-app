import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { listProblems } from '../data/problems.ts'
import { setCurrentSite, siteWalls } from '../data/currentSite.ts'
import { leaveWalls, listMyAccess, listSites, redeemWallCode, type Site } from '../data/sites.ts'
import { listPublishedWalls, type PublishedWall } from '../data/wallsApi.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { QrScanner } from './QrScanner.tsx'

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
  const [search, setSearch] = useState('')
  const [counts, setCounts] = useState<Record<string, number> | null>(null)
  const [params] = useSearchParams()
  const scanned = params.get('codigo')?.replace(/\D/g, '').slice(0, 6) ?? ''
  const [asking, setAsking] = useState<string | null>(scanned ? '' : null)
  const [code, setCode] = useState(scanned)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => Promise.all([listSites(), listPublishedWalls(), listMyAccess(userId)])
    .then(([sites, walls, access]) => setData({ sites, walls, access }))
    .catch(() => setError('No se pudieron cargar los sitios')), [userId])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    if (!data) return
    let alive = true
    // Sin la cuenta de bloques la pantalla sirve igual
    Promise.all(data.walls.filter((w) => w.is_active).map(async (w) => [w.id, (await listProblems(w.id)).length] as const))
      .then((entries) => { if (alive) setCounts(Object.fromEntries(entries)) }, () => {})
    return () => { alive = false }
  }, [data])

  const sites = data?.sites.filter((s) => s.status === 'aprobado') ?? []
  const walls = data?.walls ?? []
  const current = siteWalls(walls)[0]?.site_id
  const entered = (s: Site) => walls.filter((w) => w.site_id === s.id && data?.access.includes(w.id)).map((w) => w.id)
  /** Se puede ver: tiene alguna pared a la vista (la base solo enseña las permitidas) */
  const open = (s: Site) => walls.some((w) => w.site_id === s.id)
  const mine = sites.filter((s) => entered(s).length > 0 || s.id === current)

  function choose(s: Site) {
    if (!open(s)) return setAsking(s.name)
    setCurrentSite(s.id)
    void navigate('/')
  }

  async function redeem(value: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const found = await redeemWallCode(value)
      if (!found) return setError('Ese código no es de ninguna pared')
      setCurrentSite(found.site_id)
      void navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void redeem(code)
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

  const closeSheet = () => { setAsking(null); setScanning(false); setCode(''); setError(null) }

  const activeWalls = (s: Site) => walls.filter((w) => w.site_id === s.id && w.is_active)
  const here = sites.find((s) => s.id === current)
  const kind = (s: Site) => (s.kind === 'calle' ? 'Muro callejero' : 'Rocódromo')
  const icon = (s: Site) => <span className="ico" aria-hidden="true">{s.kind === 'calle' ? '🧱' : '🏢'}</span>
  const blocks = (n: number) => `${n} ${n === 1 ? 'bloque' : 'bloques'}`
  const found = sites.filter((s) => s.name.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')))

  return (
    <main className="narrow sitios">
      <div className="nav-top">
        <BackLink to="/" label="Muro" />
        <h1 className="titulo">Tu rocódromo</h1>
        <span style={{ width: 44 }} />
      </div>
      {here && (
        <div className="active-site">
          <small>Ahora escalas en</small>
          <strong>{here.name}</strong>
          <span>{[activeWalls(here).map((w) => w.name).join(' y '), ...(counts ? [blocks(activeWalls(here).reduce((t, w) => t + (counts[w.id] ?? 0), 0))] : [])].filter(Boolean).join(' · ')}</span>
        </div>
      )}
      <div className="seg tabs3" role="group" aria-label="Ver">
        {VIEWS.map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>)}
      </div>
      {data === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {error && asking === null && <p role="alert" className="error">{error}</p>}
      {view === 'map' && (
        <Suspense fallback={<p className="muted" aria-busy="true">Cargando el mapa…</p>}>
          <SiteMap markers={sites.flatMap((s) => (s.lat === null || s.lng === null ? [] : [{ lat: s.lat, lng: s.lng, label: s.name, onTap: () => choose(s) }]))} />
        </Suspense>
      )}
      {view === 'mine' && (
        <>
          {mine.map((s) => (
            <section key={s.id} className="site-card" aria-label={s.name}>
              <header>
                {icon(s)}
                <span className="txt"><strong>{s.name}</strong><small>{kind(s)}</small></span>
                {s.id === current && <span className="ok-tag">Tu rocódromo</span>}
                {s.is_private && entered(s).length > 0 && (
                  <button type="button" className="link danger" aria-label={`Quitar ${s.name}`} onClick={() => void leave(s)}>Quitar</button>
                )}
              </header>
              <ul className="muros">
                {activeWalls(s).map((w) => (
                  <li key={w.id}>
                    <button type="button" className="muro-opt" aria-pressed={s.id === current} onClick={() => choose(s)}>
                      <span className="txt"><strong>{w.name}</strong>{counts && <small>{blocks(counts[w.id] ?? 0)}</small>}</span>
                      {s.id === current ? <span className="ok-tag">Montado</span> : <span className="ver">Ver bloques ›</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <button type="button" className="secondary code-btn" onClick={() => setAsking('')}>🔒 Tengo un código</button>
          <p className="muted" style={{ textAlign: 'center' }}>Los muros callejeros se ven sin código. En un rocódromo, cada pared tiene un cartel con su código: escanéalo con la Básica (tuya o de tu rocódromo) para poder elegirla. La app recuerda tu rocódromo.</p>
        </>
      )}
      {view === 'all' && (
        <>
          <input type="search" aria-label="Buscar sitio" placeholder="Buscar rocódromo o muro" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="grupo">
            {found.map((s) => (
              <li key={s.id}>
                <button type="button" className="rowlink" aria-current={s.id === current || undefined} onClick={() => choose(s)}>
                  {icon(s)}
                  <span className="txt">{s.name}<small>{[kind(s), ...(open(s) ? [`${activeWalls(s).length} ${activeWalls(s).length === 1 ? 'muro' : 'muros'}`] : ['Hace falta su código'])].join(' · ')}</small></span>
                  {mine.includes(s) && <span className="ok-tag">Tuyo</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {asking !== null && (
        <Sheet title={asking ? `Código de ${asking}` : 'Tengo un código'} onClose={closeSheet}>
          {basic && scanning ? (
            <>
              <QrScanner onFound={(c) => { setScanning(false); setCode(c); void redeem(c) }} />
              <div className="sheet-actions"><button type="button" className="secondary" onClick={() => setScanning(false)}>Escribir el código</button></div>
            </>
          ) : basic ? (
            <form onSubmit={submit}>
              <label htmlFor="wall-code">Código de la pared</label>
              <div className="pw">
                <input id="wall-code" inputMode="numeric" autoComplete="off" required maxLength={6} pattern="[0-9]{6}" placeholder="6 cifras"
                  value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
                <button type="button" className="pw-eye" aria-label="Escanear con la cámara" onClick={() => { setError(null); setScanning(true) }}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4ZM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /></svg>
                </button>
              </div>
              <p className="muted">Está en el cartel de la pared. Toca la cámara para escanear su QR.</p>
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
    </main>
  )
}
