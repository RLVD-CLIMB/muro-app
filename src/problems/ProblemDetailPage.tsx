import { TabBar } from '../ui/TabBar.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { RuleIcons } from '../ui/RuleIcons.tsx'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { withReturn } from '../auth/LoginPage.tsx'
import { deleteAscent, listAscents, type Ascent } from '../data/ascents.ts'
import { deleteProblem, loadProblem, problemRepeats, type ProblemListItem } from '../data/problems.ts'
import { listVariants, problemName, type Variant } from '../data/variants.ts'
import { loadVersion, panelImageUrl } from '../data/wallsApi.ts'
import { SaveButton } from '../folders/SaveButton.tsx'
import { useFolders } from '../folders/useFolders.ts'
import { king } from '../lib/community.ts'
import { gradeLabel } from '../lib/grades.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { problemGrade } from './filters.ts'
import { BoltIcon } from '../ui/BoltIcon.tsx'
import { AscentSheet } from './AscentSheet.tsx'
import { attemptsLabel } from '../lib/attempts.ts'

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
  const [confirming, setConfirming] = useState<number | null>(null) // repeticiones que se perderían, al pedir confirmación
  const [variants, setVariants] = useState<Variant[]>([])
  const [parent, setParent] = useState<{ id: string; name: string } | null>(null)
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
  const problemId = problem?.id, parentId = problem?.parent_id
  useEffect(() => {
    if (!problemId) return
    let alive = true
    Promise.resolve(listVariants(problemId)).then((v) => alive && setVariants(v)).catch(() => {})
    if (parentId) Promise.resolve(problemName(parentId)).then((name) => alive && setParent(name ? { id: parentId, name } : null)).catch(() => {})
    else setParent(null) // eslint-disable-line react-hooks/set-state-in-effect
    return () => { alive = false }
  }, [problemId, parentId])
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
  const canDelete = profile !== null && (problem.setter_id === profile.id || profile.is_admin)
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

  async function askDelete(problem: ProblemListItem) {
    setDeleting(true)
    setError(null)
    try {
      const repeats = await problemRepeats(problem.id)
      if (mounted.current) setConfirming(repeats)
    } catch {
      setError('No se pudo borrar el bloque')
    }
    setDeleting(false)
  }

  async function removeProblem(problem: ProblemListItem, withVariants = false) {
    setDeleting(true)
    setError(null)
    try {
      // Variantes: se borran las que se piden; las demás quedan como bloques sueltos (lo hace la base al borrar el padre)
      if (withVariants) for (const v of variants) await deleteProblem(v.id).catch(() => {})
      await deleteProblem(problem.id)
      // Si ya se ha salido, navegar devolvería a esta pantalla
      if (mounted.current) navigate(`/?${back}`)
    } catch {
      setError('No se pudo borrar el bloque')
      setConfirming(null)
    }
    setDeleting(false)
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

      {parent && <p className="muted">Variante de <Link to={`/bloques/${parent.id}`}>{parent.name}</Link></p>}
      {(variants.length > 0 || (profile && !problem.is_draft && !problem.parent_id && wall?.version.is_active)) && (
        <section className="variants" aria-label="Variantes">
          <h2>Variantes</h2>
          <ul>
            {variants.map((v) => <li key={v.id}><Link to={`/bloques/${v.id}`}>{v.name}</Link> <span className="muted">{gradeLabel(v.setter_grade)}</span></li>)}
          </ul>
          {profile && !problem.is_draft && !problem.parent_id && wall?.version.is_active
            && <Link className="button secondary" to={`/bloques/nuevo?variante=${problem.id}`}>Crear variante</Link>}
        </section>
      )}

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

      {/* Lo último de la pantalla, aparte de lo demás */}
      {canDelete && (
        <section className="danger-zone" aria-label="Borrar bloque">
          <p className="muted">Se borra el bloque y todas sus ascensiones. No se puede deshacer.</p>
          <button type="button" className="big-button danger-solid" disabled={deleting} onClick={() => askDelete(problem)}>Borrar bloque</button>
        </section>
      )}
      {confirming !== null && (
        <Sheet title={`¿Borrar «${problem.name}»?`} onClose={() => setConfirming(null)}>
          <p>{confirming ? `Se perderán ${confirming === 1 ? '1 repetición' : `${confirming} repeticiones`} y no se puede deshacer.` : 'No se puede deshacer.'}</p>
          {variants.length > 0 ? (
            <>
              <p>Este bloque tiene {variants.length === 1 ? '1 variante' : `${variants.length} variantes`}. ¿Qué hacemos con {variants.length === 1 ? 'ella' : 'ellas'}?</p>
              <button type="button" className="big-button" disabled={deleting} onClick={() => removeProblem(problem, false)}>Borrar solo este y dejarlas como bloques separados</button>
              <button type="button" className="big-button danger-solid" disabled={deleting} onClick={() => removeProblem(problem, true)}>Borrar también las variantes</button>
            </>
          ) : (
            <button type="button" className="big-button danger-solid" disabled={deleting} onClick={() => removeProblem(problem)}>Confirmar borrado</button>
          )}
          <button type="button" className="link" onClick={() => setConfirming(null)}>Cancelar</button>
        </Sheet>
      )}
      {logging && canLog && profile && (
        <AscentSheet problemId={problem.id} grade={problemGrade(problem)} onClose={closeForm} onSaved={logged} />
      )}
      <TabBar />
    </main>
  )
}

