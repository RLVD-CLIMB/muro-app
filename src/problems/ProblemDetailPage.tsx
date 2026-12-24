import { TabBar } from '../ui/TabBar.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { withReturn } from '../auth/LoginPage.tsx'
import { useMySites } from '../auth/useMySites.ts'
import { deleteAscent, listAscents, type Ascent } from '../data/ascents.ts'
import { deleteProblem, listProblems, loadProblem, problemRepeats, type ProblemListItem } from '../data/problems.ts'
import { listVariants, problemName, type Variant } from '../data/variants.ts'
import { loadVersion, panelImageUrl } from '../data/wallsApi.ts'
import { SaveButton } from '../folders/SaveButton.tsx'
import { useFolders } from '../folders/useFolders.ts'
import { king } from '../lib/community.ts'
import { gradeLabel } from '../lib/grades.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { problemGrade, problemMeta } from './filters.ts'
import { AscentSheet } from './AscentSheet.tsx'
import { MAX_ATTEMPTS } from '../lib/attempts.ts'
import { DoneIcon } from '../ui/CardIcons.tsx'
import { BoltIcon } from '../ui/BoltIcon.tsx'
import { FeetIcon, HandsIcon } from '../ui/RuleIcons.tsx'
import { initials } from '../lib/initials.ts'

/** «2026-11-30» → «30/11/2026», sin pasar por Date para que no cambie de día */
/** Segundos para arrepentirse antes de que se borre de verdad */
const UNDO_MS = 6000
/** Cuánta gente se enseña antes de «Ver los N» */
const FEW = 3

const dayMonth = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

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
  const { sites: mySites } = useMySites(profile?.is_admin)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [menu, setMenu] = useState(false)
  const [crown, setCrown] = useState(false)
  const [copied, setCopied] = useState(false)
  // Ascensión quitada de la vista y aún sin borrar: se puede deshacer
  const [undo, setUndo] = useState<string | null>(null)
  const pending = useRef<{ id: string; timer: number } | null>(null)
  const [confirming, setConfirming] = useState<number | null>(null) // repeticiones que se perderían, al pedir confirmación
  const [variants, setVariants] = useState<Variant[]>([])
  const [parent, setParent] = useState<{ id: string; name: string } | null>(null)
  // «¡Hecho!» de la principal llega aquí con el formulario ya pedido: en el estado, o en
  // ?hecho=1 si antes ha habido que entrar o unirse
  const [logging, setLogging] = useState(
    Boolean((location.state as { hecho?: boolean } | null)?.hecho) || params.get('hecho') === '1')
  // Lo último que se ha guardado, para decirlo si luego no se puede recargar
  const [everyone, setEveryone] = useState(false)
  const [saved, setSaved] = useState<'apuntada' | 'borrada' | null>(null)
  const folders = useFolders()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      // Al salir, lo que estaba por borrarse se borra
      const due = pending.current
      pending.current = null
      if (due) { clearTimeout(due.timer); deleteAscent(due.id).catch(() => {}) }
    }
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
  // Para pintar las variantes como en la lista: miniatura, estrellas, repeticiones y autor
  const itemsResult = useLoaded(variants.length ? problem?.version_id ?? null : null, () => listProblems(problem!.version_id), version)
  const items = itemsResult && 'value' in itemsResult ? itemsResult.value : []
  const withAscents = userId && problem && !problem.is_draft
  const ascentsResult = useLoaded(withAscents ? `${id} ${userId}` : null, () => listAscents(id), version)

  const ruler = ascentsResult && 'value' in ascentsResult
    ? king(ascentsResult.value, new Date().toLocaleDateString('sv-SE'))
    : null

  if (!problem) {
    return (
      <main className="narrow">
        <div className="nav-top"><BackLink to="/" label="Muro" name="Volver al muro" /></div>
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
  // Quien lleva el rocódromo quita lo que sobre en sus paredes, pero no cambia lo que hizo otro
  const canDelete = profile !== null && (problem.setter_id === profile.id || profile.is_admin
    || Boolean(mySites?.some((s) => s.active && s.id === wall?.version.site_id)))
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

  async function commit() {
    const due = pending.current
    if (!due) return
    pending.current = null
    clearTimeout(due.timer)
    try {
      await deleteAscent(due.id)
      if (!mounted.current) return
      setSaved('borrada')
      setVersion((v) => v + 1)
    } catch {
      if (mounted.current) setError('No se pudo borrar la ascensión')
    }
    if (mounted.current) setUndo((u) => (u === due.id ? null : u))
  }

  function remove(ascent: Ascent) {
    void commit() // la anterior ya no se puede deshacer
    setError(null)
    setUndo(ascent.id)
    pending.current = { id: ascent.id, timer: window.setTimeout(() => void commit(), UNDO_MS) }
  }

  function keep() {
    if (pending.current) clearTimeout(pending.current.timer)
    pending.current = null
    setUndo(null)
  }

  async function share(problem: ProblemListItem) {
    const url = `${window.location.origin}${import.meta.env.BASE_URL}bloques/${problem.id}`
    try {
      if (navigator.share) await navigator.share({ title: problem.name, url })
      else { await navigator.clipboard.writeText(url); setCopied(true) }
      setMenu(false)
    } catch { /* cancelado */ }
  }

  const who = ascentsResult && 'value' in ascentsResult ? ascentsResult.value.filter((a) => a.id !== undo) : []

  // Una fila por persona: su última vez, cuántas y en cuántos intentos le salió mejor
  const people = who.filter((a, i) => who.findIndex((b) => b.userId === a.userId) === i).map((last) => {
    const all = who.filter((a) => a.userId === last.userId)
    return { last, times: all.length, attempts: Math.min(...all.map((a) => a.attempts ?? Infinity)) }
  })
  const flashes = people.filter((p) => p.attempts === 1).length

  return (
    <main className="narrow detail">
      <div className="nav-top">
        <BackLink to={`/?${back}`} label={inactive ? 'Lista' : 'Muro'} name={inactive ? 'Volver a la lista' : 'Volver al muro'} />
        <button type="button" className="icon-btn" aria-label="Más opciones del bloque" onClick={() => setMenu(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg></button>
      </div>
      <div className="detail-title">
        <b className="grade">{gradeLabel(problemGrade(problem))}</b>
        <div>
          <h1>{problem.name}{problem.is_draft && <> <span className="badge">Borrador</span></>}</h1>
          {problem.setterName && <p>de {profile
            ? <Link to={`/autor/${problem.setter_id}`} state={{ back: `${location.pathname}${location.search}`, label: 'Bloque' }}>{problem.setterName} ›</Link>
            : <b>{problem.setterName}</b>}</p>}
        </div>
      </div>

      <div className="detail-wall">
        {wall ? <WallViewer data={wall} roles={problem.roles} focus imageUrl={panelImageUrl} />
          : wallResult ? <p role="alert" className="error">No se pudo cargar el muro</p>
          : <p className="muted" aria-busy="true">Cargando el muro…</p>}
      </div>

      <div className="act-row">
        <SaveButton className="save-btn" problem={problem} folders={folders} returnPath={`${location.pathname}?${own}`} />
        {canLog && (profile
          ? <button type="button" className="main" onClick={() => setLogging(true)}><DoneIcon />¡Hecho!</button>
          : <Link className="button main" to={withReturn(session ? '/unirse' : '/login', returnPath)}><DoneIcon />¡Hecho!</Link>)}
      </div>
      {inactive && <p className="muted read-only"><b>Pared antigua.</b> Solo para consultar.</p>}

      <dl className="figures">
        <div><dt><span className="st">★</span> nota</dt><dd>{problem.avg_stars === null ? '–' : Number(problem.avg_stars).toFixed(1).replace('.', ',')}</dd></div>
        <div><dt>{problem.repeats === 1 ? 'repetición' : 'repeticiones'}</dt><dd>{problem.repeats}</dd></div>
        {/* Sin cuenta no se ve quién lo ha hecho, ni cómo */}
        {withAscents && <div><dt><BoltIcon /> Flash</dt><dd>{ascentsResult && 'value' in ascentsResult ? flashes : '–'}</dd></div>}
      </dl>

      {problem.description && (
        <section className="info-box quote" aria-label="Comentario del autor">
          <span className="av" aria-hidden="true">{initials(problem.setterName ?? '')}</span>
          <div>
            <small>{problem.setterName ? `${problem.setterName}, que lo ha creado` : 'Quien lo ha creado'}</small>
            <p className="detail-description">{problem.description}</p>
          </div>
        </section>
      )}
      <section className="info-box">
        <h2 id="reglas">Reglas</h2>
        <ul className="rules" aria-labelledby="reglas">
          <li><FeetIcon free={problem.feet_rule === 'free'} decorative />
            {problem.feet_rule === 'free' ? <div><strong>Pies libres</strong><small>Puedes pisar cualquier presa</small></div>
              : <div><strong>Solo pies marcados</strong><small>Los que tienen el borde amarillo</small></div>}</li>
          <li><HandsIcon noSharing={Boolean(problem.no_sharing)} decorative />
            {problem.no_sharing ? <div><strong>Prohibido compartir</strong><small>No puedes poner las dos manos en la misma</small></div>
              : <div><strong>Se comparte presa</strong><small>Puedes poner las dos manos en la misma</small></div>}</li>
        </ul>
      </section>
      <section className="info-box">
        <h2>¿Es un {gradeLabel(problemGrade(problem))}?</h2>
        <dl className="opinions">
          <div><dt>dice {problem.setterName || 'el autor'}</dt><dd>{gradeLabel(problem.setter_grade)}</dd></div>
          <div><dt>dice la gente{people.length > 0 && ` (${people.length === 1 ? '1 voto' : `${people.length} votos`})`}</dt><dd>{problem.consensus_grade === null ? '–' : gradeLabel(problem.consensus_grade)}</dd></div>
        </dl>
      </section>

      {error && <p role="alert" className="error">{error}</p>}
      {saved && outdated && (
        <p role="status">Ascensión {saved}, pero no se ha podido actualizar la página. Recárgala para ver los datos.</p>
      )}

      {undo && (
        <p className="undo" role="status">Ascensión borrada <button type="button" className="link" onClick={keep}>Deshacer</button></p>
      )}
      {withAscents && (
        <section className="info-box">
          <div className="sec-head">
            <h2 id="quien">Quién lo ha hecho</h2>
            {people.length > FEW && <button type="button" className="link" aria-expanded={everyone} onClick={() => setEveryone(!everyone)}>{everyone ? 'Ver menos' : `Ver los ${people.length}`}</button>}
          </div>
          {ruler && crown && (
            <p className="globo rey abajo" role="status"><strong>👑 Rey del bloque: {ruler.name}</strong><br />Lo ha repetido más veces que nadie en los últimos 90 días ({ruler.times}). Lo ve todo el mundo; repítelo más que {ruler.name} y la corona pasa a ti.</p>
          )}
          {!ascentsResult ? <p className="muted" aria-busy="true">Cargando…</p>
            : 'failed' in ascentsResult ? <p role="alert" className="error">No se pudo cargar quién lo ha hecho</p>
            : people.length === 0 ? <p className="muted">Todavía nadie</p>
            : (
              <ul className="who-list" aria-labelledby="quien">
                {(everyone ? people : people.slice(0, FEW)).map(({ last, times, attempts }) => (
                  <li key={last.userId} className="info-row">
                    <span className="av" aria-hidden="true">{initials(last.name)}</span>
                    <div>
                      <strong>{last.name}{ruler && ruler.userId === last.userId && <button type="button" className="rey-btn" aria-expanded={crown} aria-label={`Rey del bloque: ${ruler.name}. Qué significa`} onClick={() => setCrown(!crown)}>👑</button>}</strong>
                      <small>{dayMonth(last.climbedOn)}{times > 1 && ` · lo ha hecho ${times} veces`}</small>
                    </div>
                    {attempts === 1 ? <span className="end flash"><BoltIcon /> Flash</span>
                      : attempts < Infinity && <span className="end">{attempts >= MAX_ATTEMPTS ? `${MAX_ATTEMPTS}+` : attempts} intentos</span>}
                    {/* La base no deja tocar ascensiones de una pared apagada. Con varias, se borra la última */}
                    {active && last.userId === userId && (
                      <button type="button" className="link danger" aria-label={times > 1 ? 'Borrar la última' : 'Borrar'} onClick={() => remove(last)}>✕</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </section>
      )}

      {parent && <p className="muted">Variante de <Link to={`/bloques/${parent.id}`}>{parent.name}</Link></p>}
      {(variants.length > 0 || (profile && !problem.is_draft && !problem.parent_id && active)) && (
        <section className="info-box" aria-label="Variantes">
          <div className="sec-head">
            <h2>Variantes ({variants.length})</h2>
            {profile && !problem.is_draft && !problem.parent_id && active
              && <Link to={`/bloques/nuevo?variante=${problem.id}`} aria-label="Crear variante">+ Crear</Link>}
          </div>
          {variants.length > 0 && <ul>
            {variants.map((v) => {
              const item = items.find((p) => p.id === v.id)
              return (
                <li key={v.id}>
                  <Link className="info-row" to={`/bloques/${v.id}`}>
                    <span className="av sq">{gradeLabel(item ? problemGrade(item) : v.setter_grade)}</span>
                    <div><strong>{v.name}</strong>{item && <small>{problemMeta(item)}</small>}</div>
                    <span className="end" aria-hidden="true">›</span>
                  </Link>
                </li>
              )
            })}
          </ul>}
        </section>
      )}

      {menu && (
        <Sheet title={problem.name} onClose={() => setMenu(false)}>
          {canEdit && <Link className="button secondary big-button" to={`/bloques/${problem.id}/editar`}>Editar bloque</Link>}
          {!problem.is_draft && <button type="button" className="big-button secondary" onClick={() => share(problem)}>{copied ? 'Enlace copiado' : 'Compartir'}</button>}
          {canDelete && <button type="button" className="big-button danger-solid" disabled={deleting} onClick={() => { setMenu(false); askDelete(problem) }}>Borrar bloque</button>}
          <button type="button" className="link" onClick={() => setMenu(false)}>Cancelar</button>
        </Sheet>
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
        <AscentSheet problemId={problem.id} name={problem.name} grade={problemGrade(problem)} back="Volver al bloque" onClose={closeForm} onSaved={logged} />
      )}
      <TabBar />
    </main>
  )
}

