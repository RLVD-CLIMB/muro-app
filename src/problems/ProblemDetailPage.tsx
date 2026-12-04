import { TabBar } from '../ui/TabBar.tsx'
import { RuleIcons } from '../ui/RuleIcons.tsx'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { withReturn } from '../auth/LoginPage.tsx'
import { deleteAscent, listAscents, logAscent, type Ascent } from '../data/ascents.ts'
import { loadProblem, type ProblemListItem } from '../data/problems.ts'
import { loadVersion, panelImageUrl } from '../data/wallsApi.ts'
import { SaveButton } from '../folders/SaveButton.tsx'
import { useFolders } from '../folders/useFolders.ts'
import { king } from '../lib/community.ts'
import { FONT_GRADES, gradeLabel } from '../lib/grades.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { problemGrade } from './filters.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { BoltIcon } from '../ui/BoltIcon.tsx'
import { attemptsLabel, MAX_ATTEMPTS } from '../lib/attempts.ts'

/** «2026-11-30» → «30/11/2026», sin pasar por Date para que no cambie de día */
const shortDate = (iso: string) => iso.split('-').reverse().join('/')

/** `stale`: se ve el último valor bueno porque la recarga falló */
type Loaded<T> = { key: string; value: T; stale?: boolean } | { key: string; failed: true }

/**
 * Pide algo y lo recuerda junto a la clave con la que se pidió. Al subir `version` se
 * vuelve a pedir sin vaciar lo que ya se ve, y si eso falla se conserva. Con `key` null
 * no pide nada.
 */
function useLoaded<T>(key: string | null, load: () => Promise<T>, version = 0): Loaded<T> | null {
  const [state, setState] = useState<Loaded<T> | null>(null)
  useEffect(() => {
    if (key === null) return
    let alive = true
    load()
      .then((value) => { if (alive) setState({ key, value }) })
      .catch(() => {
        if (!alive) return
        setState((prev) => prev && prev.key === key && 'value' in prev ? { ...prev, stale: true } : { key, failed: true })
      })
    return () => { alive = false }
    // `load` cambia en cada pintado: lo que decide cuándo pedir son la clave y la versión
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])
  return state && state.key === key ? state : null
}

/** El detalle de un bloque, público. Apuntar y ver quién lo ha hecho son cosa de miembros. */
export function ProblemDetailPage() {
  const { id = '' } = useParams()
  const { session, profile, loading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const userId = profile?.id
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  // «¡Hecho!» de la principal llega aquí con el formulario ya pedido: en el estado, o en
  // ?hecho=1 si antes ha habido que entrar o unirse
  const [logging, setLogging] = useState(
    Boolean((location.state as { hecho?: boolean } | null)?.hecho) || params.get('hecho') === '1')
  // Lo último que se ha guardado, para decirlo si luego no se puede recargar
  const [saved, setSaved] = useState<'apuntada' | 'borrada' | null>(null)
  const folders = useFolders()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // userId en la clave: al entrar o salir cambian los borradores que se pueden ver
  const problemResult = useLoaded(loading ? null : `${id} ${userId}`, () => loadProblem(id), version)
  const problem = problemResult && 'value' in problemResult ? problemResult.value : null
  const wallResult = useLoaded(problem?.version_id ?? null, () => loadVersion(problem!.version_id))
  const wall = wallResult && 'value' in wallResult ? wallResult.value : null
  const withAscents = userId && problem && !problem.is_draft
  const ascentsResult = useLoaded(withAscents ? `${id} ${userId}` : null, () => listAscents(id), version)

  const ruler = ascentsResult && 'value' in ascentsResult
    ? king(ascentsResult.value, new Date().toLocaleDateString('sv-SE'))
    : null

  if (!problem) {
    return (
      <main className="narrow">
        <p><Link to="/">Volver al muro</Link></p>
        {!problemResult ? <p className="muted" aria-busy="true">Cargando…</p>
          : 'failed' in problemResult ? <p role="alert" className="error">No se pudo cargar el bloque</p>
          : <p>Este bloque no existe</p>}
        <TabBar />
      </main>
    )
  }

  const own = new URLSearchParams(params)
  own.delete('hecho')
  const back = new URLSearchParams(own)
  const inactive = Boolean(wall && !wall.version.is_active)
  // Un bloque de otra pared no se lleva al muro principal: se vuelve a la lista, con esa pared marcada
  if (inactive) {
    if (!back.get('paredes')) back.set('paredes', wall!.version.id)
    back.set('ver', 'lista')
  } else back.set('bloque', problem.id)
  const returnParams = new URLSearchParams(own)
  returnParams.set('hecho', '1')
  const returnPath = `${location.pathname}?${returnParams}`
  // En una pared que no está activa todo es consulta; un borrador no se apunta
  const active = Boolean(wall?.version.is_active)
  const canLog = active && !problem.is_draft
  const canEdit = active && profile !== null && (problem.setter_id === profile.id || profile.is_admin)
  const outdated = (problemResult && 'stale' in problemResult && problemResult.stale)
    || (ascentsResult && ('failed' in ascentsResult || ascentsResult.stale))

  function closeForm() {
    setLogging(false)
    // Que al recargar no vuelva a salir el formulario
    if (location.state || params.has('hecho')) {
      navigate({ pathname: location.pathname, search: own.toString() }, { replace: true, state: null })
    }
  }

  function logged() {
    // Si ya se ha salido mientras guardaba, navegar devolvería a esta pantalla
    if (!mounted.current) return
    closeForm()
    setError(null)
    setSaved('apuntada')
    setVersion((v) => v + 1)
  }

  async function remove(ascent: Ascent) {
    if (!window.confirm(`¿Borrar tu ascensión del ${shortDate(ascent.climbedOn)}? No se puede deshacer.`)) return
    setDeleting(true)
    setError(null)
    try {
      await deleteAscent(ascent.id)
      setSaved('borrada')
      setVersion((v) => v + 1)
    } catch {
      setError('No se pudo borrar la ascensión')
    }
    setDeleting(false)
  }

  return (
    <main className="narrow">
      <p><Link to={`/?${back}`}>{inactive ? 'Volver a la lista' : 'Volver al muro'}</Link></p>
      <h1>{problem.name}{problem.is_draft && <> <span className="badge">Borrador</span></>}</h1>

      <div className="detail-wall">
        {wall ? <WallViewer data={wall} roles={problem.roles} focus imageUrl={panelImageUrl} />
          : wallResult ? <p role="alert" className="error">No se pudo cargar el muro</p>
          : <p className="muted" aria-busy="true">Cargando el muro…</p>}
      </div>

      <div className="row">
        {canLog && (profile
          ? <button type="button" onClick={() => setLogging(true)}>¡Hecho!</button>
          : <Link className="button" to={withReturn(session ? '/unirse' : '/login', returnPath)}>¡Hecho!</Link>)}
        <SaveButton problem={problem} folders={folders} returnPath={`${location.pathname}?${own}`} />
        {canEdit && <Link className="button secondary" to={`/bloques/${problem.id}/editar`}>Editar bloque</Link>}
      </div>

      <RuleIcons problem={problem} />
      <dl className="detail-data">
        {problem.setterName && <><dt>Autor</dt><dd>{problem.setterName}</dd></>}
        <dt>Grado del autor</dt><dd>{gradeLabel(problem.setter_grade)}</dd>
        <dt>Grado de consenso</dt><dd>{problem.consensus_grade === null ? '–' : gradeLabel(problem.consensus_grade)}</dd>
        <dt>Estrellas</dt><dd>★{problem.avg_stars === null ? '–' : Number(problem.avg_stars).toFixed(1)}</dd>
        <dt>Repeticiones</dt><dd>{problem.repeats}</dd>
        {ruler && <><dt>Rey del bloque</dt><dd>👑 {ruler.name} ({ruler.times} {ruler.times === 1 ? 'vez' : 'veces'} en 90 días)</dd></>}
        <dt>Pies</dt><dd>{problem.feet_rule === 'free' ? 'Pies libres' : 'Solo pies marcados'}</dd>
        <dt>Manos</dt><dd>{problem.no_sharing ? 'Prohibido compartir' : 'Se puede compartir'}</dd>
      </dl>
      {problem.description && <p className="detail-description">{problem.description}</p>}

      {error && <p role="alert" className="error">{error}</p>}
      {saved && outdated && (
        <p role="status">Ascensión {saved}, pero no se ha podido actualizar la página. Recárgala para ver los datos.</p>
      )}

      {withAscents && (
        <section>
          <h2 id="quien">Quién lo ha hecho</h2>
          {!ascentsResult ? <p className="muted" aria-busy="true">Cargando…</p>
            : 'failed' in ascentsResult ? <p role="alert" className="error">No se pudo cargar quién lo ha hecho</p>
            : ascentsResult.value.length === 0 ? <p className="muted">Todavía nadie</p>
            : (
              <ul className="problem-list" aria-labelledby="quien">
                {ascentsResult.value.map((a) => (
                  <li key={a.id}>
                    <div className="problem-item">
                      <strong>{a.name}</strong>
                      <span className="muted">
                        {shortDate(a.climbedOn)} · ★{a.stars} · {gradeLabel(a.grade)}
                        {a.attempts ? <> · {a.attempts === 1 && <BoltIcon />}{attemptsLabel(a.attempts)}</> : null}
                      </span>
                    </div>
                    {/* La base no deja tocar ascensiones de una pared apagada */}
                    {active && a.userId === userId && (
                      <button type="button" className="link danger" disabled={deleting} onClick={() => remove(a)}>Borrar</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </section>
      )}

      {logging && canLog && profile && (
        <AscentSheet problem={problem} onClose={closeForm} onSaved={logged} />
      )}
      <TabBar />
    </main>
  )
}

type AscentSheetProps = { problem: ProblemListItem; onClose: () => void; onSaved: () => void }

function AscentSheet({ problem, onClose, onSaved }: AscentSheetProps) {
  const [stars, setStars] = useState(0)
  const [grade, setGrade] = useState(problemGrade(problem))
  const [attempts, setAttempts] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!stars) return setError('Elige las estrellas')
    if (!attempts) return setError('Elige en cuántos intentos')
    setBusy(true)
    setError(null)
    try {
      await logAscent({ problemId: problem.id, stars, grade, attempts })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo apuntar la ascensión')
      setBusy(false)
    }
  }

  // Mientras guarda no se cierra: reabrirla permitiría apuntar lo mismo dos veces
  const close = () => { if (!busy) onClose() }

  return (
    <Sheet title="¡Hecho!" onClose={close}>
      <form onSubmit={submit}>
        <div className="stars" role="group" aria-label="Estrellas">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={n === 1 ? '1 estrella' : `${n} estrellas`}
              aria-pressed={stars === n} className={n <= stars ? 'on' : ''}
              onClick={() => { setStars(n); setError(null) }}>
              {n <= stars ? '★' : '☆'}
            </button>
          ))}
        </div>
        <div className="attempts" role="group" aria-label="Intentos">
          <button type="button" className="flash" aria-label="Flash" aria-pressed={attempts === 1}
            onClick={() => { setAttempts(1); setError(null) }}><BoltIcon />Flash</button>
          <div className="attempts-row">
            {Array.from({ length: MAX_ATTEMPTS - 1 }, (_, i) => i + 2).map((n) => (
              <button key={n} type="button" aria-pressed={attempts === n}
                aria-label={n === MAX_ATTEMPTS ? '10 o más intentos' : `${n} intentos`}
                onClick={() => { setAttempts(n); setError(null) }}>
                {n === MAX_ATTEMPTS ? `${n}+` : n}
              </button>
            ))}
          </div>
        </div>
        <label>
          Grado propuesto
          <MenuSelect label="Grado propuesto" chosen={[String(grade)]} options={FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))} onChange={([v]) => setGrade(Number(v))} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="sheet-actions">
          <button type="submit" disabled={busy}>Apuntar</button>
          <button type="button" className="link" disabled={busy} onClick={close}>Cancelar</button>
        </div>
      </form>
    </Sheet>
  )
}
