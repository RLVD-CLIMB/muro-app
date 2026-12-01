import { useAuth } from '../auth/AuthProvider.tsx'
import type { ProblemListItem } from '../data/problems.ts'
import type { PublishedWall } from '../data/wallsApi.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { FeetIcon, HandsIcon } from '../ui/RuleIcons.tsx'
import type { ProblemFilter } from './filters.ts'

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

type Props = {
  filter: ProblemFilter
  onChange: (patch: Partial<ProblemFilter>) => void
  onClear: () => void
  walls: PublishedWall[]
  selected: PublishedWall[]
  onWall: (id: string) => void
  problems: ProblemListItem[]
}

const number = (v: string) => (v === '' ? undefined : Number(v))

export function FilterPanel({ filter, onChange, onClear, walls, selected, onWall, problems }: Props) {
  const { profile } = useAuth()
  const setters = [...new Map(problems.filter((p) => !p.is_draft && p.setterName).map((p) => [p.setter_id, p.setterName]))]
    .sort((a, b) => a[1].localeCompare(b[1], 'es'))
  const grades = (
    <>
      <option value="">Cualquiera</option>
      {FONT_GRADES.map((g, i) => <option key={g} value={i}>{g}</option>)}
    </>
  )

  return (
    <>
      <div className="chips" role="group" aria-label="Pared">
        <span>Pared</span>
        {walls.map((w) => (
          <button key={w.id} type="button" aria-pressed={selected.some((s) => s.id === w.id)} onClick={() => onWall(w.id)}>
            {w.is_active ? 'Actual' : w.name}
          </button>
        ))}
      </div>
      <div className="filters">
        <label>
          Grado mínimo
          <select value={filter.gradeMin ?? ''} onChange={(e) => onChange({ gradeMin: number(e.target.value) })}>{grades}</select>
        </label>
        <label>
          Grado máximo
          <select value={filter.gradeMax ?? ''} onChange={(e) => onChange({ gradeMax: number(e.target.value) })}>{grades}</select>
        </label>
        <label>
          Estrellas
          <select value={filter.minStars ?? ''} onChange={(e) => onChange({ minStars: number(e.target.value) })}>
            <option value="">Cualquiera</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 5 ? '5' : `${n} o más`}</option>)}
          </select>
        </label>
        <label>
          Repeticiones
          <select value={filter.minRepeats ?? ''} onChange={(e) => onChange({ minRepeats: number(e.target.value) })}>
            <option value="">Cualquiera</option>
            {[1, 3, 5, 10, 20].map((n) => <option key={n} value={n}>{`${n} o más`}</option>)}
          </select>
        </label>
        {setters.length > 0 && (
          <label>
            Autor
            <select value={filter.setterId ?? ''} onChange={(e) => onChange({ setterId: e.target.value || undefined })}>
              <option value="">Cualquiera</option>
              {setters.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        )}
        {profile && (
          <label>
            Hechos
            <select value={filter.done ?? ''} onChange={(e) => onChange({ done: (e.target.value || undefined) as ProblemFilter['done'] })}>
              <option value="">Todos</option>
              <option value="mine">Hechos</option>
              <option value="notMine">Sin hacer</option>
            </select>
          </label>
        )}
        <label>
          Orden
          <select value={filter.sort} onChange={(e) => onChange({ sort: e.target.value as ProblemFilter['sort'], random: undefined })}>
            <option value="newest">Recientes</option>
            <option value="popular">Populares</option>
            <option value="grade">Grado: menor a mayor</option>
            <option value="gradeDesc">Grado: mayor a menor</option>
          </select>
        </label>
      </div>
      <div className="rule-filters" role="group" aria-label="Reglas">
        {RULE_FILTERS.map(({ key, states }) => {
          const index = states.findIndex((st) => st.value === filter[key])
          const { label, icon } = states[Math.max(0, index)]!
          return (
            <button key={key} type="button" aria-pressed={index >= 0}
              onClick={() => onChange({ [key]: states[(index + 1) % states.length]!.value })}>
              {icon}
              <span>{label}</span>
            </button>
          )
        })}
      </div>
      <button type="button" className="link" onClick={onClear}>Quitar filtros</button>
    </>
  )
}
