import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useState } from 'react'
import { Link, useHref, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { siteWalls } from '../data/currentSite.ts'
import { setProblemParent } from '../data/variants.ts'
import { loadProblem, saveProblem, ProblemSaveError, type FeetRule } from '../data/problems.ts'
import type { Hold, WallData } from '../data/walls.ts'
import { listPublishedWalls, loadVersion, panelImageUrl, type PublishedWall } from '../data/wallsApi.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { HOLD_ROLES, ROLE_LABEL, ROLE_STYLE, type HoldRole } from '../lib/roles.ts'
import { FeetIcon, HandsIcon } from '../ui/RuleIcons.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { MenuSelect } from '../ui/MenuSelect.tsx'

const DEFAULT_GRADE = 4 // 6A
/** Nombre que pone save_problem a un borrador guardado sin nombre */
const AUTO_DRAFT_NAME = 'Borrador'
/** Guarda en el móvil que no se quiere volver a ver cómo se crea un bloque */
const HIDE_HELP_KEY = 'aviso-crear-oculto'

function helpHidden() {
  try { return localStorage.getItem(HIDE_HELP_KEY) === '1' } catch { return false }
}

type Loaded =
  | { state: 'cargando' }
  | { state: 'sin-pared' }
  | { state: 'sin-presas' }
  | { state: 'no-editable'; message: string }
  | { state: 'listo'; wall: WallData }

/** Sin pies marcados, pies libres */
const autoFeet = (roles: HoldRole[]): FeetRule => (roles.includes('foot') ? 'marked' : 'free')

/**
 * Regla de la paleta: con un tipo elegido, tocar una presa sin rol se lo asigna,
 * tocarla con ese mismo rol la desmarca y con otro rol la cambia al elegido.
 */
export function applyRole(roles: Readonly<Record<string, HoldRole>>, holdId: string, active: HoldRole): Record<string, HoldRole> {
  const copy = { ...roles }
  if (copy[holdId] === active) delete copy[holdId]
  else copy[holdId] = active
  return copy
}

/** Crear un bloque nuevo (/bloques/nuevo) o editar uno (/bloques/:id/editar). */
export function ProblemEditorPage() {
  const { id } = useParams()
  /** Bloque principal, si lo que se crea es una variante suya */
  const variantOf = useSearchParams()[0].get('variante')
  const { profile } = useAuth()
  const navigate = useNavigate()
  const basic = useBasic()

  const [loaded, setLoaded] = useState<Loaded>({ state: 'cargando' })
  const [roles, setRoles] = useState<Record<string, HoldRole>>({})
  /** Las presas con las que se abrió: si no cambian, salir no pregunta */
  const [initial, setInitial] = useState<Record<string, HoldRole>>({})
  /** Adonde se quería ir con cambios sin guardar; null = no se está saliendo */
  const [leaving, setLeaving] = useState<string | -1 | null>(null)
  const base = useHref('/')
  const [active, setActive] = useState<HoldRole>('start')
  const [wasDraft, setWasDraft] = useState(false)
  const [saving, setSaving] = useState(false)

  const [name, setName] = useState('')
  const [grade, setGrade] = useState(DEFAULT_GRADE)
  /** Lo que ha elegido el autor; null = automático según haya pies marcados */
  const [chosenFeet, setFeetRule] = useState<FeetRule | null>(null)
  const [description, setDescription] = useState('')
  const [noSharing, setNoSharing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Con varias paredes activas se elige en cuál es el bloque nuevo */
  const [activeWalls, setActiveWalls] = useState<PublishedWall[]>([])
  const [wantedWall, setWantedWall] = useState<string | null>(null)
  const [help, setHelp] = useState(() => !helpHidden())
  const [neverAgain, setNeverAgain] = useState(false)

  function closeHelp() {
    setHelp(false)
    // Sin almacenamiento (modo privado) simplemente vuelve a salir
    if (neverAgain) try { localStorage.setItem(HIDE_HELP_KEY, '1') } catch { /* nada */ }
  }

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        if (!id) {
          // Variante: parte de las presas, el grado y el aviso del bloque principal
          const base = variantOf ? await loadProblem(variantOf) : null
          const actives = siteWalls(await listPublishedWalls()).filter((w) => w.is_active)
          const asked = actives.find((w) => w.id === (base?.version_id ?? wantedWall))
          const wall = await loadVersion(asked?.id ?? actives[0]?.id)
          if (!alive) return
          setActiveWalls(actives)
          if (variantOf) {
            if (base && wall && base.version_id === wall.version.id && !base.parent_id) {
              setRoles(base.roles)
              setGrade(base.setter_grade)
              setFeetRule(null)
              setNoSharing(Boolean(base.no_sharing))
            }
          }
          if (!wall) setLoaded({ state: 'sin-pared' })
          else if (wall.holds.length === 0) setLoaded({ state: 'sin-presas' })
          else setLoaded({ state: 'listo', wall })
          return
        }
        const problem = await loadProblem(id)
        if (!problem) {
          if (alive) setLoaded({ state: 'no-editable', message: 'Este bloque no existe' })
          return
        }
        if (profile && problem.setter_id !== profile.id && !profile.is_admin) {
          if (alive) setLoaded({ state: 'no-editable', message: 'Solo el autor o el admin pueden editar este bloque' })
          return
        }
        const wall = await loadVersion(problem.version_id)
        if (!alive) return
        if (!wall?.version.is_active) {
          setLoaded({ state: 'no-editable', message: 'Este bloque es de una pared anterior y ya no se puede editar' })
          return
        }
        setRoles(problem.roles)
        setInitial(problem.roles)
        // El automático no cuenta como puesto: al publicar hay que elegir uno
        setName(problem.is_draft && problem.name === AUTO_DRAFT_NAME ? '' : problem.name)
        setGrade(problem.setter_grade)
        // Solo cuenta como elegido si no es lo que saldría solo: así un borrador sigue siendo automático
        const stored: FeetRule = problem.feet_rule === 'free' ? 'free' : 'marked'
        setFeetRule(stored === autoFeet(Object.values(problem.roles)) ? null : stored)
        setDescription(problem.description)
        setNoSharing(Boolean(problem.no_sharing))
        setWasDraft(problem.is_draft)
        setLoaded({ state: 'listo', wall })
      } catch {
        if (alive) setLoaded({ state: 'no-editable', message: 'No se pudo cargar el muro' })
      }
    })()
    return () => { alive = false }
  }, [id, profile, variantOf, wantedWall])

  function onHoldTap(h: Hold) {
    setRoles((r) => applyRole(r, h.id, active))
  }

  const counts = Object.fromEntries(HOLD_ROLES.map((r) => [r, Object.values(roles).filter((x) => x === r).length]))
  const feetRule = chosenFeet ?? autoFeet(Object.values(roles))
  const missing = [!counts.start && 'salida', !counts.top && 'top'].filter(Boolean).join(' y ')

  async function save(draft: boolean, then: string | -1 = '/') {
    if (!draft) {
      if (!name.trim()) return setError('Ponle nombre')
      if (counts.start === 0) return setError('Marca al menos una presa de salida')
      if (counts.top === 0) return setError('Marca al menos una presa de top')
    }
    setBusy(true)
    setError(null)
    try {
      const saved = await saveProblem({
        id,
        name,
        setterGrade: grade,
        description,
        feetRule,
        noSharing,
        draft,
        holds: Object.entries(roles).map(([holdId, role]) => ({ holdId, role })),
      })
      if (variantOf && !id) {
        try { await setProblemParent(saved, variantOf) } catch { /* queda como bloque suelto; se puede repetir desde el detalle */ }
      }
      if (then === -1) navigate(-1)
      else navigate(then, { replace: true })
    } catch (err) {
      setError(err instanceof ProblemSaveError ? err.message : 'No se pudo guardar el bloque')
      setBusy(false)
    }
  }

  const changed = Object.keys({ ...roles, ...initial }).some((h) => roles[h] !== initial[h])
  /** Un bloque ya publicado no vuelve a borrador solo por salir */
  const published = Boolean(id) && !wasDraft

  function leave(to: string | -1) {
    setLeaving(null)
    if (to === -1) navigate(-1)
    else navigate(to)
  }
  // Las pestañas de abajo son enlaces: se paran antes de que naveguen
  function onLinkClick(e: React.MouseEvent) {
    const link = (e.target as Element).closest('a[href]')
    if (!link || !changed) return
    e.preventDefault()
    setError(null)
    setLeaving(`/${link.getAttribute('href')!.slice(base.length)}`)
  }

  // La base lo rechaza igualmente: aquí se avisa antes de elegir presas
  if (!id && !basic) {
    return (
      <main className="narrow">
        <div className="nav-top"><BackLink to="/" label="Muro" name="Volver al muro" /></div>
        <h1>Crear está en pausa</h1>
        <p>Para crear bloques hace falta la Básica. Pídesela a quien administra la app: ahora no cuesta nada. Tus bloques y tus marcas siguen guardados.</p>
        <Link className="button" to="/perfil/cuenta">Ver mi suscripción</Link>
        <TabBar />
      </main>
    )
  }

  if (loaded.state === 'cargando') return <p className="center muted" aria-busy="true">Cargando el muro…</p>
  if (loaded.state !== 'listo') {
    return (
      <main className="narrow">
        <div className="nav-top"><BackLink to="/" label="Muro" name="Volver al muro" /></div>
        <h1>{id ? 'Editar bloque' : 'Nuevo bloque'}</h1>
        {loaded.state === 'sin-pared' && <p>No hay ninguna pared activa. Cuando el admin active una, podrás crear bloques.</p>}
        {loaded.state === 'sin-presas' && (
          <>
            <p>El admin aún no ha marcado las presas de esta pared, así que todavía no se pueden crear bloques.</p>
            {profile?.is_admin && <p><Link to="/admin">Ir a Administración para marcar las presas</Link></p>}
          </>
        )}
        {loaded.state === 'no-editable' && <p>{loaded.message}</p>}
        <TabBar />
      </main>
    )
  }

  return (
    // `data-sin-guardar`: el gesto de volver propio no actúa mientras haya cambios
    <main className="full" onClickCapture={onLinkClick} data-sin-guardar={changed || undefined}>
      <section className="wizard editor">
        <header className="editor-head">
          <button type="button" className="link" onClick={() => { setError(null); if (changed) setLeaving(-1); else navigate(-1) }}>Cancelar</button>
          {!id && !variantOf && activeWalls.length > 1
            ? <MenuSelect label="Pared" chosen={[loaded.wall.version.id]} options={activeWalls.map((w) => ({ value: w.id, label: w.name }))}
                onChange={([w]) => { if (w && w !== loaded.wall.version.id) { setRoles({}); setWantedWall(w) } }} />
            : <h2>{id ? 'Editar bloque' : 'Nuevo bloque'}</h2>}
          <button type="button" className={missing ? 'link strong pending' : 'link strong'} aria-label="Guardar Bloque" onClick={() => { setError(null); setSaving(true) }}>Guardar</button>
        </header>

        <div className="editor-stage">
          <div className="picker">
            <WallViewer data={loaded.wall} roles={roles} showAllHolds loupe imageUrl={panelImageUrl} onHoldTap={onHoldTap} />
          </div>
          {missing && <div className="need" role="status">Para guardar falta: <b>{missing}</b></div>}
        </div>

        <div className="role-bar" role="group" aria-label="Tipo de presa">
          {HOLD_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={active === r}
              className={active === r ? 'active' : ''}
              style={{ '--role': ROLE_STYLE[r].color } as React.CSSProperties}
              onClick={() => setActive(r)}
            >
              <span className={`role-swatch role-${r}`} aria-hidden="true" />
              {ROLE_LABEL[r]}
              <strong data-testid={`cuenta-${r}`} className={counts[r] ? undefined : 'zero'}>{counts[r]}</strong>
            </button>
          ))}
        </div>
      </section>

      <TabBar />

      {leaving !== null && (
        <Sheet title="¿Salir sin publicar?" onClose={() => { if (!busy) setLeaving(null) }}>
          <p>
            {published ? 'Tienes cambios sin guardar en este bloque.'
              : 'Puedes guardar lo que llevas en Borradores, que solo ves tú, o eliminarlo.'}
          </p>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            {published
              ? <button type="button" disabled={busy} onClick={() => { setLeaving(null); setSaving(true) }}>Guardar cambios</button>
              : <button type="button" disabled={busy} onClick={() => save(true, leaving)}>Guardar en borradores</button>}
            <button type="button" className="secondary danger" disabled={busy} onClick={() => leave(leaving)}>
              {id ? 'Descartar cambios' : 'Eliminar'}
            </button>
            <button type="button" className="link" disabled={busy} onClick={() => setLeaving(null)}>Seguir editando</button>
          </div>
        </Sheet>
      )}

      {help && (
        <Sheet title="Cómo crear un bloque" onClose={closeHelp}>
          <p>Elige abajo Salida, Mano, Pie o Top y toca las presas del muro. Tocar otra vez una presa la desmarca.</p>
          <p>Pellizca para ampliar y mantén el dedo para ver la lupa. Al terminar, pulsa Guardar.</p>
          <label className="check-row">
            <input type="checkbox" checked={neverAgain} onChange={(e) => setNeverAgain(e.target.checked)} /> No volver a mostrar este mensaje
          </label>
          <div className="sheet-actions">
            <button type="button" onClick={closeHelp}>Entendido</button>
          </div>
        </Sheet>
      )}

      {saving && (
        <Sheet title="Guardar bloque" onClose={() => setSaving(false)}>
          {wasDraft && <p className="muted">Ahora es un borrador: solo lo ves tú.</p>}
          <div className="sheet-form">
            <label>
              Nombre
              <input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Grado
              <MenuSelect label="Grado" chosen={[String(grade)]} options={FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))} onChange={([v]) => setGrade(Number(v))} />
            </label>
            <div>
              <p className="sheet-q">Pies <FeetIcon free={feetRule === 'free'} /></p>
              <div className="seg" role="group" aria-label="Pies">
                <button type="button" aria-pressed={feetRule === 'marked'} onClick={() => setFeetRule('marked')}>Solo los marcados</button>
                <button type="button" aria-pressed={feetRule === 'free'} onClick={() => setFeetRule('free')}>Libres</button>
              </div>
            </div>
            <label className="hide-row">
              <span>Prohibido compartir presa <HandsIcon noSharing={noSharing} /></span>
              <button type="button" role="switch" className="switch" aria-checked={noSharing} aria-label="Prohibido compartir presa" onClick={() => setNoSharing(!noSharing)} />
            </label>
            <label>
              Comentario (opcional)
              <textarea maxLength={500} rows={6} value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={() => save(false)}>Publicar bloque</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => save(true)}>Guardar como borrador</button>
            <button type="button" className="link" onClick={() => setSaving(false)}>Seguir editando</button>
          </div>
          <p className="muted small">Publicado lo ve todo el mundo. Un borrador solo lo ves tú, puede estar a medias y lo publicas cuando quieras.</p>
        </Sheet>
      )}
    </main>
  )
}
