import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { loadProblem, saveProblem, ProblemSaveError, type FeetRule } from '../data/problems.ts'
import type { Hold, WallData } from '../data/walls.ts'
import { loadVersion, panelImageUrl } from '../data/wallsApi.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { HOLD_ROLES, nextRole, ROLE_LABEL, ROLE_STYLE, type HoldRole } from '../lib/roles.ts'
import { WallViewer } from '../wall/WallViewer.tsx'

const DEFAULT_GRADE = 4 // 6A

type Loaded =
  | { state: 'cargando' }
  | { state: 'sin-pared' }
  | { state: 'no-editable'; message: string }
  | { state: 'listo'; wall: WallData }

/** Crear un bloque nuevo (/bloques/nuevo) o editar uno (/bloques/:id/editar). */
export function ProblemEditorPage() {
  const { id } = useParams()
  const { profile } = useAuth()
  const navigate = useNavigate()

  const [loaded, setLoaded] = useState<Loaded>({ state: 'cargando' })
  const [roles, setRoles] = useState<Record<string, HoldRole>>({})
  const [step, setStep] = useState<'presas' | 'datos'>('presas')
  const [name, setName] = useState('')
  const [grade, setGrade] = useState(DEFAULT_GRADE)
  const [feetRule, setFeetRule] = useState<FeetRule>('marked')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        if (!id) {
          const wall = await loadVersion()
          if (alive) setLoaded(wall ? { state: 'listo', wall } : { state: 'sin-pared' })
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
        setName(problem.name)
        setGrade(problem.setter_grade)
        setFeetRule(problem.feet_rule === 'free' ? 'free' : 'marked')
        setDescription(problem.description)
        setLoaded({ state: 'listo', wall })
      } catch {
        if (alive) setLoaded({ state: 'no-editable', message: 'No se pudo cargar el muro' })
      }
    })()
    return () => { alive = false }
  }, [id, profile])

  function toggle(h: Hold) {
    setError(null)
    setRoles((r) => {
      const next = nextRole(r[h.id] ?? null)
      const copy = { ...r }
      if (next) copy[h.id] = next
      else delete copy[h.id]
      return copy
    })
  }

  const counts = Object.fromEntries(HOLD_ROLES.map((role) => [role, Object.values(roles).filter((r) => r === role).length]))

  function toDetails() {
    if (counts.start === 0) return setError('Marca al menos una presa de salida')
    if (counts.top === 0) return setError('Marca al menos una presa de top')
    setError(null)
    setStep('datos')
  }

  async function save() {
    if (!name.trim()) return setError('Ponle nombre')
    setBusy(true)
    setError(null)
    try {
      await saveProblem({
        id,
        name,
        setterGrade: grade,
        description,
        feetRule,
        holds: Object.entries(roles).map(([holdId, role]) => ({ holdId, role })),
      })
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof ProblemSaveError ? err.message : 'No se pudo guardar el bloque')
      setBusy(false)
    }
  }

  if (loaded.state === 'cargando') return <p className="center muted" aria-busy="true">Cargando el muro…</p>
  if (loaded.state === 'sin-pared' || loaded.state === 'no-editable') {
    return (
      <main className="narrow">
        <h1>{id ? 'Editar bloque' : 'Nuevo bloque'}</h1>
        <p>{loaded.state === 'sin-pared' ? 'Aún no hay ninguna pared publicada. Cuando el admin publique una, podrás crear bloques.' : loaded.message}</p>
        <Link to="/">Volver al muro</Link>
      </main>
    )
  }

  return (
    <main className="full">
      <section className="wizard">
        <header className="wizard-head">
          <h2>{id ? 'Editar bloque' : 'Nuevo bloque'}</h2>
          <button type="button" className="link" onClick={() => navigate(-1)}>Cancelar</button>
        </header>

        {step === 'presas' && (
          <>
            <p className="wizard-hint">Toca las presas: cada toque cambia mano → pie → salida → top → nada. Mantén el dedo para la lupa.</p>
            <div className="picker">
              <WallViewer data={loaded.wall} roles={roles} showAllHolds loupe imageUrl={panelImageUrl} onHoldTap={toggle} />
            </div>
            <ul className="role-counts" aria-label="Presas marcadas">
              {HOLD_ROLES.map((role) => (
                <li key={role} style={{ borderColor: ROLE_STYLE[role].color }}>
                  {ROLE_LABEL[role]} <strong data-testid={`cuenta-${role}`}>{counts[role]}</strong>
                </li>
              ))}
            </ul>
            <div className="wizard-actions">
              <button type="button" onClick={toDetails}>Siguiente</button>
            </div>
          </>
        )}

        {step === 'datos' && (
          <div className="wizard-body narrow-inner">
            <label>
              Nombre
              <input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Grado
              <select value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
                {FONT_GRADES.map((g, i) => <option key={g} value={i}>{g}</option>)}
              </select>
            </label>
            <fieldset className="radios">
              <legend>Pies</legend>
              <label><input type="radio" name="pies" checked={feetRule === 'marked'} onChange={() => setFeetRule('marked')} /> Solo pies marcados</label>
              <label><input type="radio" name="pies" checked={feetRule === 'free'} onChange={() => setFeetRule('free')} /> Pies libres</label>
            </fieldset>
            <label>
              Descripción (opcional)
              <textarea maxLength={500} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
            <div className="wizard-actions">
              <button type="button" className="secondary" onClick={() => setStep('presas')}>Atrás</button>
              <button type="button" disabled={busy} onClick={save}>Guardar bloque</button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="error wizard-error">{error}</p>}
      </section>
    </main>
  )
}
