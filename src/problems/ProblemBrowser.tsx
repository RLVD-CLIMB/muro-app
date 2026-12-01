import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { withReturn } from '../auth/LoginPage.tsx'
import { deleteProblem, problemRepeats, type ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import { panelImageUrl } from '../data/wallsApi.ts'
import { RuleIcons } from '../ui/RuleIcons.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { problemSummary } from './filters.ts'
import { useFilteredProblems } from './useFilteredProblems.ts'

/** Deslizamiento horizontal mínimo (px) sobre la cabecera para cambiar de bloque. */
const SWIPE_PX = 50

type Props = {
  wall: WallData
  problems: ProblemListItem[]
  isAdmin: boolean
  /** Ruta de la lista de esta pared; se le añaden los filtros actuales */
  listPath: string
  onDeleted: (id: string) => void
  /** Barra inferior: recibe la ruta de la lista con los filtros actuales */
  renderActions?: (listTo: string) => ReactNode
}

function withParams(path: string, extra: URLSearchParams): string {
  const [base, query = ''] = path.split('?')
  const params = new URLSearchParams(query)
  for (const [k, v] of extra) params.set(k, v)
  const s = params.toString()
  return s ? `${base}?${s}` : base!
}

/** El muro con un bloque en modo foco, y los controles para pasar al anterior o al siguiente. */
export function ProblemBrowser({ wall, problems, isAdmin, listPath, onDeleted, renderActions = (to) => (
  <nav className="action-bar"><Link className="button secondary" to={to}>Ver Bloques</Link></nav>
) }: Props) {
  const [params, setParams] = useSearchParams()
  const { filtered } = useFilteredProblems(problems)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const { session, profile } = useAuth()

  const list = filtered ?? []
  const index = Math.max(0, list.findIndex((p) => p.id === params.get('bloque')))
  const current = list[index]

  // Los filtros viajan al detalle para que al volver sigan puestos
  const filters = new URLSearchParams(params)
  filters.delete('bloque')
  const detailPath = current ? withParams(`/bloques/${current.id}`, filters) : ''
  // Si antes hay que entrar o unirse, ?hecho=1 hace que al volver se abra el formulario
  const returnPath = detailPath && withParams(detailPath, new URLSearchParams({ hecho: '1' }))
  const donePath = !session ? withReturn('/login', returnPath)
    : !profile ? withReturn('/unirse', returnPath)
    : detailPath

  function show(problem: ProblemListItem | undefined) {
    if (!problem) return
    setError(null)
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('bloque', problem.id)
      return next
    }, { replace: true })
  }

  function onPointerUp(e: React.PointerEvent) {
    const from = swipe.current
    swipe.current = null
    if (!from || busy) return
    const dx = e.clientX - from.x
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(e.clientY - from.y)) return
    // Como pasar página: hacia la izquierda, el siguiente
    show(list[dx < 0 ? index + 1 : index - 1])
  }

  async function remove(problem: ProblemListItem) {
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
        onDeleted(problem.id)
      }
    } catch {
      setError('No se pudo borrar el bloque')
    }
    setBusy(false)
  }

  const emptyText = !filtered ? 'Cargando…'
    : problems.some((p) => !p.is_draft) ? 'Ningún bloque con esos filtros'
    : 'Aún no hay bloques en esta pared'

  return (
    <>
      <div className="browser-wall">
        <WallViewer data={wall} roles={current?.roles ?? {}} focus={Boolean(current)} imageUrl={panelImageUrl} />
      </div>

      {error && <p role="alert" className="error browser-error">{error}</p>}

      <div
        className="problem-head"
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { swipe.current = null }}
      >
        <button type="button" className="secondary" aria-label="Bloque anterior"
          disabled={busy || !current || index === 0} onClick={() => show(list[index - 1])}>‹</button>
        <div className="problem-title" aria-live="polite">
          {current ? <h2>{current.name} · {problemSummary(current)}</h2> : <p className="muted">{emptyText}</p>}
          {current && <RuleIcons problem={current} />}
          {current && (
            <div className="problem-actions">
              <Link to={detailPath}>Ver detalle</Link>
              {/* Solo en la pared activa; en las demás todo es consulta */}
              {wall.version.is_active && (
                <Link to={donePath} state={profile ? { hecho: true } : undefined}>¡Hecho!</Link>
              )}
              {(isAdmin || (profile && current.setter_id === profile.id)) && (
                <details className="more">
                  <summary aria-label="Más opciones">···</summary>
                  <button type="button" className="link danger" disabled={busy} onClick={() => remove(current)}>Borrar bloque</button>
                </details>
              )}
            </div>
          )}
        </div>
        <button type="button" className="secondary" aria-label="Bloque siguiente"
          disabled={busy || !current || index === list.length - 1} onClick={() => show(list[index + 1])}>›</button>
      </div>
      {renderActions(withParams(listPath, params))}
    </>
  )
}
