import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import type { ProblemListItem } from '../data/problems.ts'
import type { PublishedWall } from '../data/wallsApi.ts'
import { FeetIcon, HandsIcon } from '../ui/RuleIcons.tsx'
import type { ProblemFilter } from './filters.ts'
import { GradeRange } from './GradeRange.tsx'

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

const wallName = (w: PublishedWall) => (w.is_active ? 'Actual' : w.name)

/** Desplegable de paredes: arranca con la actual y, al abrirlo, se marcan las anteriores que se quieran sumar. */
function WallSelect({ walls, selected, onWall }: { walls: PublishedWall[]; selected: PublishedWall[]; onWall: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="wall-select" role="group" aria-label="Pared">
      <button type="button" className="select-button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{selected.map(wallName).join(', ') || 'Ninguna'}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} /></svg>
      </button>
      {open && (
        <div className="select-options">
          {walls.map((w) => (
            <button key={w.id} type="button" aria-pressed={selected.some((s) => s.id === w.id)} onClick={() => onWall(w.id)}>
              {wallName(w)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Estrellas mínimas y orden: botones en vez de listas, como en la maqueta */
const STARS: [number | undefined, string][] = [[undefined, 'Todas'], [3, '3+'], [4, '4+'], [5, '5']]
const SORTS: [ProblemFilter['sort'], string][] = [['newest', 'Recientes'], ['popular', 'Populares'], ['grade', 'Grado ↑'], ['gradeDesc', 'Grado ↓']]

const number = (v: string) => (v === '' ? undefined : Number(v))

export function FilterPanel({ filter, onChange, onClear, walls, selected, onWall, problems }: Props) {
  const { profile } = useAuth()
  const setters = [...new Map(problems.filter((p) => !p.is_draft && p.setterName).map((p) => [p.setter_id, p.setterName]))]
    .sort((a, b) => a[1].localeCompare(b[1], 'es'))

  return (
    <>
      <div className="frow"><span>Pared</span><WallSelect walls={walls} selected={selected} onWall={onWall} /></div>
      <div className="frow">
        <span>Grado</span>
        <GradeRange min={filter.gradeMin} max={filter.gradeMax} onChange={onChange} />
      </div>
      <div className="frow">
        <span>Estrellas</span>
        <div className="seg" role="group" aria-label="Estrellas">
          {STARS.map(([value, text]) => (
            <button key={text} type="button" aria-pressed={filter.minStars === value} onClick={() => onChange({ minStars: value })}>{text}</button>
          ))}
        </div>
      </div>
      <div className="frow">
        <span>Orden</span>
        <div className="seg four" role="group" aria-label="Orden">
          {SORTS.map(([value, text]) => (
            <button key={value} type="button" aria-pressed={filter.sort === value} onClick={() => onChange({ sort: value, random: undefined })}>{text}</button>
          ))}
        </div>
      </div>
      <div className="frow">
        <span>Repeticiones</span>
        <select aria-label="Repeticiones" value={filter.minRepeats ?? ''} onChange={(e) => onChange({ minRepeats: number(e.target.value) })}>
          <option value="">Cualquiera</option>
          {[1, 3, 5, 10, 20].map((n) => <option key={n} value={n}>{`${n} o más`}</option>)}
        </select>
      </div>
      {setters.length > 0 && (
        <div className="frow">
          <span>Autor</span>
          <select aria-label="Autor" value={filter.setterId ?? ''} onChange={(e) => onChange({ setterId: e.target.value || undefined })}>
            <option value="">Cualquiera</option>
            {setters.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
      )}
      {profile && (
        <div className="frow">
          <span>Hechos</span>
          <select aria-label="Hechos" value={filter.done ?? ''} onChange={(e) => onChange({ done: (e.target.value || undefined) as ProblemFilter['done'] })}>
            <option value="">Todos</option>
            <option value="mine">Hechos</option>
            <option value="notMine">Sin hacer</option>
          </select>
        </div>
      )}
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
