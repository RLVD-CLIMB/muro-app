import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { withReturn } from '../auth/LoginPage.tsx'
import { deleteProblem, problemRepeats, type ProblemListItem } from '../data/problems.ts'
import { wallBounds } from '../data/walls.ts'
import { panelImageUrl } from '../data/wallsApi.ts'
import { SaveButton } from '../folders/SaveButton.tsx'
import { useFolders } from '../folders/useFolders.ts'
import { DiceIcon, DoneIcon, FilterIcon, InfoIcon, ListIcon } from '../ui/CardIcons.tsx'
import { gradeLabel } from '../lib/grades.ts'
import { RuleIcons } from '../ui/RuleIcons.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { FilterPanel } from './FilterPanel.tsx'
import { HomeHeader } from './HomeHeader.tsx'
import { problemGrade, problemMeta, withFilter, type ProblemFilter } from './filters.ts'
import { ProblemCard } from './ProblemCard.tsx'
import { ProblemList } from './ProblemList.tsx'
import { useBrowse, useWallsData } from './useBrowse.ts'
import { useFilteredProblems } from './useFilteredProblems.ts'
import { wallGap } from './wallGap.ts'

/** Qué hay abierto en la tarjeta: nada (cerrada), solo los botones, filtros o la lista. */
type Pane = null | 'menu' | 'filtros' | 'lista'

const NONE: ProblemListItem[] = []

/** La principal: el muro con un bloque pintado, y la tarjeta para elegirlo. Pública. */
export function HomePage() {
  const { session, profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const { walls, selected, problems, failed, remove } = useBrowse(params.get('paredes'))
  const folders = useFolders()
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
  const [busy, setBusy] = useState(false)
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
  const { walls: wallData, failed: wallsFailed } = useWallsData([...(wallId ? [wallId] : []), ...(pane === 'lista' ? selected.map((w) => w.id) : [])])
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
  const step = (d: 1 | -1) => { if (!busy) show(list[index + d]) }
  const change = (patch: Partial<ProblemFilter>) => setParams(withFilter(params, { ...filter, ...patch }), { replace: true })

  function setWalls(next: string[]) {
    if (!next.length) return
    set((p) => {
      const onlyActive = next.length === 1 && walls?.find((w) => w.id === next[0])?.is_active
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

  async function removeProblem(problem: ProblemListItem) {
    // Mientras dura no se cambia de bloque: al terminar se salta al de al lado de este
    setBusy(true)
    setError(null)
    try {
      const repeats = await problemRepeats(problem.id)
      // Si ya se ha salido de la pantalla, ni se pregunta
      if (!mounted.current) return
      const lost = repeats === 1 ? 'Se perderá 1 repetición' : `Se perderán ${repeats} repeticiones`
      if (window.confirm(`¿Borrar «${problem.name}»? ${repeats ? `${lost}.` : 'No se puede deshacer.'}`)) {
        await deleteProblem(problem.id)
        // Navegar desde una pantalla ya cerrada devolvería a ella
        if (mounted.current) show(list[index + 1] ?? list[index - 1])
        remove(problem.id)
      }
    } catch {
      setError('No se pudo borrar el bloque')
    }
    setBusy(false)
  }

  const loading = !failed && (!walls || !problems || !filtered || waitingFolder)
  const emptyText = loading ? 'Cargando…'
    : inside && !shownProblems.length ? 'No hay bloques en esta carpeta'
    : all.some((p) => !p.is_draft) ? 'Ningún bloque con esos filtros'
    : 'Aún no hay bloques en esta pared'

  const head = (
    <div className="card-row">
      <button type="button" className="secondary arrow" aria-label="Bloque anterior"
        disabled={busy || !current || index === 0} onClick={() => step(-1)}>‹</button>
      <div className="problem-title" aria-live="polite">
        {current ? (
          <>
            <b className="grade">{gradeLabel(problemGrade(current))}</b>
            <div className="meta"><h2>{current.name}</h2><p>{problemMeta(current)}</p></div>
          </>
        ) : <p className="muted">{emptyText}</p>}
      </div>
      <button type="button" className="secondary arrow" aria-label="Bloque siguiente"
        disabled={busy || !current || index === list.length - 1} onClick={() => step(1)}>›</button>
    </div>
  )
  const actions = current && (
    <div className="problem-actions">
      <RuleIcons problem={current} />
      <Link to={detailPath} aria-label="Información" title="Información"><InfoIcon /></Link>
      {/* Solo en la pared activa; en las demás todo es consulta */}
      {shown?.is_active && (
        <Link to={donePath} className="done" state={profile ? { hecho: true } : undefined} aria-label="¡Hecho!" title="¡Hecho!"><DoneIcon /><span>¡Hecho!</span></Link>
      )}
      {/* La clave cierra la hoja si se cambia de bloque */}
      <SaveButton compact key={current.id} problem={current} folders={folders} returnPath={detailPath} />
      {profile && (profile.is_admin || current.setter_id === profile.id) && (
        <details className="more">
          <summary aria-label="Más opciones">···</summary>
          <button type="button" className="link danger" disabled={busy} onClick={() => removeProblem(current)}>Borrar bloque</button>
        </details>
      )}
    </div>
  )

  // La franja solo se quita al ampliar el muro, para que no tape presas
  const header = !wall || !zoomed
  const gap = wall ? wallGap(wallBounds(wall.panels), box.w, box.h) : 0

  return (
    <main className="full home" data-miembro={profile?.display_name}>
      {!header && <h1 className="sr-only">Spraywall</h1>}
      <div className="stage">
        <div className="browser-wall" ref={measure} style={{ '--wall-gap': `${gap}px` } as React.CSSProperties}>
          {header && <HomeHeader />}
          {wall ? <WallViewer key={wall.version.id} data={wall} roles={current?.roles ?? {}} focus={Boolean(current)}
            imageUrl={panelImageUrl} onZoomChange={setZoomed} alignBottom />
            : (
              <div className="home-message">
                {failed || wallFailed ? <p role="alert" className="error">No se pudo cargar el muro</p>
                  : walls && !wallId ? (
                    <>
                      <p>No hay ninguna pared activa</p>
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
        {/* Arrastrar hacia arriba abre; otra vez, ya abierta, saca los filtros */}
        <ProblemCard open={pane !== null} onStep={step} head={<>{head}{actions}</>}
          onOpen={(open) => setPane(!open ? null : pane === null ? 'menu' : pane === 'menu' ? 'filtros' : pane)}>
          <div className="card-buttons">
            <button type="button" aria-pressed={pane === 'filtros'} onClick={() => setPane(pane === 'filtros' ? 'menu' : 'filtros')}><FilterIcon />Filtros</button>
            <button type="button" aria-pressed={filter.random !== undefined} onClick={shuffle}><DiceIcon />Aleatorio</button>
            <button type="button" aria-pressed={pane === 'lista'} onClick={() => setPane(pane === 'lista' ? 'menu' : 'lista')}><ListIcon />Lista</button>
          </div>
          {pane === 'filtros' && (
            <FilterPanel filter={filter} onChange={change} walls={walls ?? []} selected={selected} onWalls={setWalls}
              problems={all} onClear={() => setParams(withFilter(params, { sort: 'newest' }), { replace: true })} />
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
        </ProblemCard>
      </div>
      <TabBar />
    </main>
  )
}
