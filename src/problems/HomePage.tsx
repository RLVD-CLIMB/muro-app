import { ProblemThumb } from './ProblemThumb.tsx'
import type { GuestSample } from '../data/guest.ts'
import { listSites } from '../data/sites.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { withReturn } from '../auth/LoginPage.tsx'
import type { ProblemListItem } from '../data/problems.ts'
import { wallBounds } from '../data/walls.ts'
import { panelImageUrl } from '../data/wallsApi.ts'
import { useFolders } from '../folders/useFolders.ts'
import { DiceIcon, DoneIcon, FilterIcon, ListIcon } from '../ui/CardIcons.tsx'
import { gradeLabel } from '../lib/grades.ts'
import { FeetIcon, HandsIcon } from '../ui/RuleIcons.tsx'
import { AscentSheet } from './AscentSheet.tsx'
import { stepIn } from '../ui/motion.ts'
import { Guide } from '../ui/Guide.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { FilterPanel } from './FilterPanel.tsx'
import { HomeHeader } from './HomeHeader.tsx'
import { problemGrade, problemMeta, withFilter, type ProblemFilter } from './filters.ts'
import { ProblemCard } from './ProblemCard.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { ProblemList } from './ProblemList.tsx'
import { useBrowse, useWallsData } from './useBrowse.ts'
import { useFilteredProblems } from './useFilteredProblems.ts'
import { wallGap } from './wallGap.ts'

/** Qué hay abierto en la tarjeta: nada (cerrada), solo los botones, filtros o la lista. */
type Pane = null | 'menu' | 'filtros' | 'lista'

const NONE: ProblemListItem[] = []
/** Lo que dura el aviso de pies y manos; el fundido de `.globo` en cristal.css dura lo mismo */
const LEGEND_MS = 5000
const NO_BLOCKS = 'Aún no hay bloques'

/** La principal: el muro con un bloque pintado, y la tarjeta para elegirlo. `guest` es lo que se ve sin cuenta. */
export function HomePage({ guest, onChangeSite }: { guest?: GuestSample; onChangeSite?: () => void }) {
  const { session, profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const { walls, selected, problems, failed, remove } = useBrowse(params.get('paredes'), guest)
  const folders = useFolders()
  const basic = useBasic()
  // `?carpeta=`: la principal y la lista recorren solo lo de esa carpeta
  const folder = profile ? params.get('carpeta') : null
  const chosen = folders.folders?.find((f) => (folder === 'favoritos' ? f.isFavorites : f.id === folder))
  // Favoritos puede no existir todavía: está vacía. Una carpeta que ya no existe no filtra
  const inside = chosen?.problemIds ?? (folder === 'favoritos' && folders.folders ? [] : null)
  const all = problems ?? NONE
  const shownProblems = inside ? all.filter((p) => inside.includes(p.id)) : all
  const { filter, filtered } = useFilteredProblems(shownProblems)
  const [pane, setPane] = useState<Pane>(() => {
    const ver = params.get('ver')
    return ver === 'lista' || ver === 'filtros' ? ver : null
  })
  const [error, setError] = useState<string | null>(null)
  const [zoomed, setZoomed] = useState(false)
  const [box, setBox] = useState({ w: 0, h: 0 })
  // El hueco del muro: cambia al girar el móvil o al aparecer las barras del navegador
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Con carpeta en la dirección, se espera a saber qué hay dentro
  const waitingFolder = folder !== null && folder !== 'borradores' && !folders.folders && !folders.failed
  const list = (problems && !waitingFolder && filtered) || NONE
  const index = Math.max(0, list.findIndex((p) => p.id === params.get('bloque')))
  const current: ProblemListItem | undefined = list[index]

  const wallId = current?.version_id ?? selected[0]?.id
  // Con la lista abierta, también los muros de las paredes marcadas, para las miniaturas
  const { walls: loadedWalls, failed: wallsFailed } = useWallsData(guest ? [] : [...(wallId ? [wallId] : []), ...(pane === 'lista' ? selected.map((w) => w.id) : [])])
  const wallData = guest ? new Map([[guest.wall.version.id, guest.wall]]) : loadedWalls
  const wall = (wallId && wallData.get(wallId)) || null
  const wallFailed = wallId !== undefined && wallsFailed.has(wallId)
  const shown = walls?.find((w) => w.id === wallId)

  // Filtros y pared viajan al detalle para que al volver sigan puestos
  const extra = new URLSearchParams(params)
  extra.delete('bloque')
  extra.delete('ver')
  const query = extra.toString()
  const detailPath = current ? `/bloques/${current.id}${query ? `?${query}` : ''}` : ''
  // Si antes hay que entrar o unirse, ?hecho=1 hace que al volver se abra el formulario
  const returnPath = current ? `/bloques/${current.id}?${new URLSearchParams([...extra, ['hecho', '1']])}` : ''
  const donePath = !session ? withReturn('/login', returnPath)
    : !profile ? withReturn('/unirse', returnPath)
    : detailPath

  function set(edit: (p: URLSearchParams) => void) {
    setError(null)
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.delete('ver')
      edit(next)
      return next
    }, { replace: true })
  }
  function show(problem: ProblemListItem | undefined) {
    if (problem) set((p) => p.set('bloque', problem.id))
  }
  const navigate = useNavigate()
  // Un bloque de una pared que no está activa no va al muro principal: se abre su ficha
  function pick(p: ProblemListItem) {
    if (walls?.find((w) => w.id === p.version_id)?.is_active) { show(p); setPane(null); return }
    const q = params.get('paredes')
    void navigate(`/bloques/${p.id}${q ? `?${new URLSearchParams({ paredes: q })}` : ''}`)
  }
  // Al llegar al final se da la vuelta: del primero se pasa al último y al revés
  const step = (d: 1 | -1) => {
    show(list[index < 0 ? (d === 1 ? 0 : list.length - 1) : (index + d + list.length) % list.length])
    stepIn(d)
  }
  const change = (patch: Partial<ProblemFilter>) => setParams(withFilter(params, { ...filter, ...patch }), { replace: true })

  function setWalls(next: string[]) {
    if (!next.length) return
    set((p) => {
      const active = walls?.filter((w) => w.is_active).map((w) => w.id) ?? []
      const onlyActive = next.length === active.length && active.every((id) => next.includes(id))
      if (onlyActive) p.delete('paredes')
      else p.set('paredes', next.join(','))
    })
  }

  function shuffle() {
    const on = filter.random === undefined
    set((p) => {
      if (!on) return p.delete('azar')
      p.set('azar', String(1 + Math.floor(Math.random() * 999_999)))
      p.delete('bloque')
    })
    setPane(null)
  }

  const loading = !failed && (!walls || !problems || !filtered || waitingFolder)
  const filteredOut = !loading && !(inside && !shownProblems.length) && all.some((p) => !p.is_draft)
  const emptyText = loading ? 'Cargando…' : filteredOut ? 'Ningún bloque' : inside ? 'Carpeta vacía' : NO_BLOCKS

  const [legend, setLegend] = useState<string | null>(null)
  useEffect(() => {
    if (legend === null) return
    const timer = setTimeout(() => setLegend(null), LEGEND_MS)
    return () => clearTimeout(timer)
  }, [legend])
  const [logging, setLogging] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const arrow = (d: 1 | -1) => (
    <button type="button" className="k-arrow" data-guia={d > 0 ? 'pasar' : undefined} aria-label={d < 0 ? 'Bloque anterior' : 'Bloque siguiente'} disabled={list.length < 2} onClick={() => step(d)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg></button>
  )
  const rules = (
    <button type="button" className="k-rules rule-icons" aria-label="Qué significan los iconos" aria-pressed={legend === current?.id}
      onClick={() => current && setLegend(legend === current.id ? null : current.id)}>
      {current && <><FeetIcon free={current.feet_rule === 'free'} /><HandsIcon noSharing={Boolean(current.no_sharing)} /></>}
    </button>
  )
  const doneButton = current && shown?.is_active
    ? <Link to={donePath} data-guia={basic || !shown.is_private ? 'hecho' : undefined} className={done === current.id ? 'k-done hecho' : 'k-done'} onClick={profile ? (e) => { e.preventDefault(); setLogging(current.id) } : undefined}><DoneIcon /><span>¡Hecho!</span></Link>
    // El día que se estrena un muro no hay nada que apuntar, pero sí que crear
    : profile && shown?.is_active && (basic || !shown.is_private) && emptyText === NO_BLOCKS ? <Link to="/bloques/nuevo" className="k-done">Crear uno</Link>
    : <span className="k-done off" aria-disabled="true"><DoneIcon /><span>{current ? 'Solo lectura' : '¡Hecho!'}</span></span>
  // Siempre las mismas dos filas y del mismo alto, haya bloque o no: al filtrar no se mueve nada
  const head = (
    <>
      <div className="k-top" aria-live="polite">
        {current && <b className="grade">{gradeLabel(problemGrade(current))}</b>}
        <div className="k-txt">
          <h2>{current ? <Link to={guest ? withReturn('/login', detailPath) : detailPath}><span>{current.name}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></Link> : emptyText}</h2>
          <div className="k-line">
            <p>{current ? <><span className="st">★</span>{problemMeta({ ...current, setterName: '' }).slice(1)}{current.setterName && <> · {guest ? current.setterName
            : <Link to={`/autor/${current.setter_id}`} state={{ back: `/?${params}`, label: 'Muro' }}>{current.setterName}</Link>}</>}</> : filteredOut && 'Prueba a quitar algún filtro'}</p>
            {current && rules}
          </div>
        </div>
      </div>
      <div className="k-acts">{arrow(-1)}{doneButton}{arrow(1)}</div>
      {legend !== null && legend === current?.id && (
        <p className="globo" role="status">🦶 {current.feet_rule === 'free' ? 'Pies libres' : 'Solo pies marcados'} · 🤲 {current.no_sharing ? 'Prohibido compartir presa' : 'Se puede compartir presa'}</p>
      )}
    </>
  )

  const siteId = walls?.[0]?.site_id
  const [sites, setSites] = useState<{ id: string; name: string }[]>([])
  useEffect(() => {
    if (!profile) return
    listSites().then(setSites, () => {})
  }, [profile])
  const siteName = sites.find((s) => s.id === siteId)?.name

  // La franja solo se quita al ampliar el muro, para que no tape presas
  const header = !wall || !zoomed
  const gap = wall ? wallGap(wallBounds(wall.panels), box.w, box.h) : 0

  return (
    <main className="full home" data-miembro={profile?.display_name}>
      {!header && <h1 className="sr-only">Spraywall</h1>}
      <div className="stage">
        <div className="browser-wall" ref={measure} style={{ '--wall-gap': `${gap}px` } as React.CSSProperties}>
          {header && <HomeHeader site={guest ? guest.site : siteName} onChangeSite={onChangeSite} />}
          {wall ? <WallViewer key={wall.version.id} data={wall} roles={current?.roles ?? {}} focus={Boolean(current)}
            imageUrl={panelImageUrl} onZoomChange={setZoomed} alignBottom />
            : (
              <div className="home-message">
                {failed || wallFailed ? <p role="alert" className="error">No se pudo cargar el muro</p>
                  : walls && !wallId ? (
                    <>
                      <p>No hay ninguna pared activa</p>
                      {profile && <p><Link to="/rocodromo">Tengo un código de pared</Link></p>}
                      {profile?.is_admin && <p><Link to="/admin">Ir a Administración</Link></p>}
                    </>
                  ) : <p className="muted" aria-busy="true">Cargando el muro…</p>}
              </div>
            )}
          {shown && !shown.is_active && (
            <button type="button" className={header ? 'wall-tag below' : 'wall-tag'} onClick={() => set((p) => p.delete('paredes'))}>{shown.name} ✕</button>
          )}
        </div>
        {error && <p role="alert" className="error browser-error">{error}</p>}
        {!basic && shown?.is_private && <p role="status" className="muted read-only"><b>Solo lectura.</b> Para apuntar y crear, pide la Básica a quien administra la app: ahora no cuesta nada. <Link to="/perfil/cuenta">Ver mi suscripción</Link></p>}
        {/* Arrastrar hacia arriba abre; otra vez, ya abierta, saca los filtros */}
        <ProblemCard open={pane !== null} onStep={step} head={head}
          onOpen={(open) => setPane(!open ? null : pane === null ? 'menu' : pane === 'menu' ? 'filtros' : pane)}>
          {guest ? (
            <div className="card-list">
              <p className="prev-t">📍 {guest.site} · {list.length} {list.length === 1 ? 'bloque' : 'bloques'} de muestra</p>
              <div className="join">
                <strong>Crea tu cuenta gratis</strong>
                <p className="muted">Sin cuenta solo se ven estos {list.length}. Con cuenta, todos los bloques de los muros públicos.</p>
                <Link className="button" to="/login?crear=1">Crear cuenta</Link>
                <Link className="link" to="/login">Ya tengo cuenta</Link>
              </div>
              <ul className="problem-list vista-filas" aria-label="Bloques de muestra">
                {list.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="problem-item" onClick={() => pick(p)}>
                      <span className="thumb-box">
                        {wall ? <ProblemThumb wall={wall} roles={p.roles} since={p.created_at} /> : <span className="thumb" />}
                        <b className="g">{gradeLabel(problemGrade(p))}</b>
                      </span>
                      <span className="info"><strong>{p.name}</strong><span className="muted">★ {p.avg_stars == null ? '–' : p.avg_stars.toFixed(1).replace('.', ',')} · {p.repeats} rep. · {p.setterName}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (<>
          <div className="card-buttons">
            <button type="button" aria-pressed={pane === 'filtros'} onClick={() => setPane(pane === 'filtros' ? 'menu' : 'filtros')}><FilterIcon />Filtros</button>
            <button type="button" aria-pressed={filter.random !== undefined} onClick={shuffle}><DiceIcon />Aleatorio</button>
            <button type="button" aria-pressed={pane === 'lista'} onClick={() => setPane(pane === 'lista' ? 'menu' : 'lista')}><ListIcon />Lista</button>
          </div>
          {pane === 'filtros' && (
            <FilterPanel filter={filter} onChange={change} walls={walls ?? []} selected={selected} onWalls={setWalls}
              problems={all} count={list.length} onClear={() => setParams(withFilter(params, { sort: 'newest' }), { replace: true })} />
          )}
          {pane === 'lista' && (
            <ProblemList problems={shownProblems} filtered={problems && !waitingFolder ? filtered : null} walls={walls ?? []}
              folders={folders} folder={folder === 'borradores' || folder === 'favoritos' || chosen ? folder : null}
              onFolder={(id) => set((p) => {
                if (id) p.set('carpeta', id)
                else p.delete('carpeta')
                p.delete('bloque')
                p.set('ver', 'lista')
              })}
              onDeleted={remove} onPick={pick} wallData={wallData}
              onSimilar={(p) => { const g = problemGrade(p); change({ gradeMin: g, gradeMax: g }) }} />
          )}
          </>)}
        </ProblemCard>
      </div>
      {logging && current?.id === logging && profile && (
        <AscentSheet problemId={current.id} name={current.name} grade={problemGrade(current)} isPrivate={shown?.is_private}
          onNext={list.length > 1 ? () => { setLogging(null); step(1) } : undefined}
          onClose={() => setLogging(null)} onSaved={() => setDone(current.id)} />
      )}
      {pane === null && <Guide screen="muro" />}
      <TabBar />
    </main>
  )
}
