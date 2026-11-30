import { FeetIcon, HandsIcon } from '../ui/RuleIcons.tsx'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { deleteDraft, type ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { problemSummary, withFilter, type ProblemFilter } from './filters.ts'
import { useFilteredProblems } from './useFilteredProblems.ts'
import { useWallProblems } from './useWallProblems.ts'

/** El muro de la lista: la principal, o la pared anterior indicada en `?pared=`. */
function wallPath(params: URLSearchParams, extra: Record<string, string> = {}): string {
  const rest = new URLSearchParams(params)
  const pared = rest.get('pared')
  rest.delete('pared')
  for (const [k, v] of Object.entries(extra)) rest.set(k, v)
  const base = pared ? `/paredes/${encodeURIComponent(pared)}` : '/'
  const query = rest.toString()
  return query ? `${base}?${query}` : base
}

/**
 * Un botón por regla con dos estados. Al abrir está apagado (no filtra) y enseña la primera opción;
 * el primer toque la aplica y los siguientes alternan. Se quita con «Quitar filtros».
 * El icono es decorativo: el estado va en el texto.
 */
const RULE_FILTERS = [
  {
    key: 'feet',
    states: [
      { value: 'free', label: 'Pies libres', icon: <FeetIcon free decorative /> },
      { value: 'marked', label: 'Pies marcados', icon: <FeetIcon free={false} decorative /> },
    ],
  },
  {
    key: 'sharing',
    states: [
      { value: 'allowed', label: 'Se comparte', icon: <HandsIcon noSharing={false} decorative /> },
      { value: 'forbidden', label: 'Prohibido compartir', icon: <HandsIcon noSharing decorative /> },
    ],
  },
] as const

/** Lista de bloques de la pared activa (o la de `?pared=`), con filtros y orden guardados en la URL. */
export function ProblemListPage() {
  const [params] = useSearchParams()
  const pared = params.get('pared') || undefined
  const { data, remove } = useWallProblems(pared)

  return (
    <main className="narrow">
      {pared && <p><Link to={wallPath(params)}>Volver al muro</Link></p>}
      <h1>Bloques</h1>
      {data.state === 'cargando' && <p className="muted" aria-busy="true">Cargando…</p>}
      {data.state === 'error' && <p role="alert" className="error">No se pudieron cargar los bloques</p>}
      {data.state === 'sin-pared' && <p>{pared ? 'Esa pared no existe' : 'No hay ninguna pared activa'}</p>}
      {data.state === 'listo' && <Problems wall={data.wall} problems={data.problems} onDeleted={remove} />}
      <TabBar muro={pared ? '/' : wallPath(params)} />
    </main>
  )
}

type ProblemsProps = { wall: WallData; problems: ProblemListItem[]; onDeleted: (id: string) => void }

function Problems({ wall, problems, onDeleted }: ProblemsProps) {
  const { profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const { filter, filtered } = useFilteredProblems(problems)
  const [error, setError] = useState<string | null>(null)
  const [filtering, setFiltering] = useState(false)
  const inSheet = [filter.gradeMin, filter.gradeMax, filter.minStars, filter.setterId, filter.done]
    .filter((v) => v !== undefined).length + (filter.sort === 'newest' ? 0 : 1)

  const drafts = problems.filter((p) => p.is_draft && p.setter_id === profile?.id)
  const published = problems.filter((p) => !p.is_draft)
  const setters = [...new Map(published.filter((p) => p.setterName).map((p) => [p.setter_id, p.setterName]))]
    .sort((a, b) => a[1].localeCompare(b[1], 'es'))

  function change(patch: Partial<ProblemFilter>) {
    setParams(withFilter(params, { ...filter, ...patch }), { replace: true })
  }
  const number = (v: string) => (v === '' ? undefined : Number(v))

  async function removeDraft(p: ProblemListItem) {
    if (!window.confirm(`¿Borrar el borrador «${p.name}»? No se puede deshacer.`)) return
    setError(null)
    try {
      await deleteDraft(p.id)
      onDeleted(p.id)
    } catch {
      setError('No se pudo borrar el borrador')
    }
  }

  const gradeOptions = (
    <>
      <option value="">Cualquiera</option>
      {FONT_GRADES.map((g, i) => <option key={g} value={i}>{g}</option>)}
    </>
  )

  return (
    <>
      {drafts.length > 0 && (
        <ul className="problem-list" aria-label="Tus borradores">
          {drafts.map((p) => {
            const info = <><strong>{p.name}</strong> <span className="badge">Borrador</span></>
            return (
              <li key={p.id}>
                {wall.version.is_active
                  ? <Link className="problem-item" to={`/bloques/${p.id}/editar`}>{info}</Link>
                  : <div className="problem-item">{info}</div>}
                {wall.version.is_active && (
                  <button type="button" className="link danger" onClick={() => removeDraft(p)}>Borrar borrador</button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {error && <p role="alert" className="error">{error}</p>}

      <div className="rule-filters" role="group" aria-label="Reglas">
        <button type="button" onClick={() => setFiltering(true)}>Filtros{inSheet > 0 && ` (${inSheet})`}</button>
        {RULE_FILTERS.map(({ key, states }) => {
          const index = states.findIndex((st) => st.value === filter[key])
          const { label, icon } = states[Math.max(0, index)]!
          return (
            <button key={key} type="button" aria-pressed={index >= 0}
              onClick={() => change({ [key]: states[(index + 1) % states.length]!.value })}>
              {icon}
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      {filtering && (
        <Sheet title="Filtros" onClose={() => setFiltering(false)}>
          <div className="filters">
            <label>
              Grado mínimo
              <select value={filter.gradeMin ?? ''} onChange={(e) => change({ gradeMin: number(e.target.value) })}>{gradeOptions}</select>
            </label>
            <label>
              Grado máximo
              <select value={filter.gradeMax ?? ''} onChange={(e) => change({ gradeMax: number(e.target.value) })}>{gradeOptions}</select>
            </label>
            <label>
              Estrellas
              <select value={filter.minStars ?? ''} onChange={(e) => change({ minStars: number(e.target.value) })}>
                <option value="">Cualquiera</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 5 ? '5' : `${n} o más`}</option>)}
              </select>
            </label>
            {setters.length > 0 && (
              <label>
                Autor
                <select value={filter.setterId ?? ''} onChange={(e) => change({ setterId: e.target.value || undefined })}>
                  <option value="">Cualquiera</option>
                  {setters.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            {profile && (
              <label>
                Hechos
                <select value={filter.done ?? ''} onChange={(e) => change({ done: (e.target.value || undefined) as ProblemFilter['done'] })}>
                  <option value="">Todos</option>
                  <option value="mine">Hechos</option>
                  <option value="notMine">Sin hacer</option>
                </select>
              </label>
            )}
            <label>
              Orden
              <select value={filter.sort} onChange={(e) => change({ sort: e.target.value as ProblemFilter['sort'] })}>
                <option value="newest">Recientes</option>
                <option value="popular">Populares</option>
                <option value="grade">Grado</option>
              </select>
            </label>
          </div>
          <div className="sheet-actions">
            <button type="button" onClick={() => setFiltering(false)}>Listo</button>
          </div>
        </Sheet>
      )}

      {(filter.feet || filter.sharing) && (
        <button type="button" className="link" onClick={() => change({ feet: undefined, sharing: undefined })}>Quitar filtros</button>
      )}

      {!filtered && <p className="muted" aria-busy="true">Cargando…</p>}
      {filtered?.length === 0 && (
        <p className="muted">{published.length ? 'Ningún bloque con esos filtros' : 'Aún no hay bloques en esta pared'}</p>
      )}
      {filtered && filtered.length > 0 && (
        <ul className="problem-list" aria-label="Bloques">
          {filtered.map((p) => (
            <li key={p.id}>
              <Link className="problem-item" to={wallPath(params, { bloque: p.id })}>
                <strong>{p.name}</strong>
                <span className="muted">{problemSummary(p)}{p.setterName && ` · ${p.setterName}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
