import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listClimbs } from '../data/community.ts'
import { gradeLabel, warmupRange } from '../lib/grades.ts'
import { level } from '../lib/progress.ts'
import { localToday } from '../lib/today.ts'
import type { ProblemListItem } from '../data/problems.ts'
import type { PublishedWall } from '../data/wallsApi.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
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
  /** Las paredes marcadas, nunca ninguna */
  onWalls: (ids: string[]) => void
  problems: ProblemListItem[]
}

/** «Actual» solo si no hay duda de cuál es */
const wallName = (w: PublishedWall, all: PublishedWall[]) => (w.is_active && all.filter((x) => x.is_active).length === 1 ? 'Actual' : w.name)

/** Estrellas mínimas y orden: botones en vez de listas, como en la maqueta */
const STARS: [number | undefined, string][] = [[undefined, 'Todas'], [3, '3+'], [4, '4+'], [5, '5']]
const SORTS: [ProblemFilter['sort'], string][] = [['newest', 'Recientes'], ['popular', 'Populares'], ['grade', 'Grado ↑'], ['gradeDesc', 'Grado ↓']]

const number = (v: string) => (v === '' ? undefined : Number(v))

export function FilterPanel({ filter, onChange, onClear, walls, selected, onWalls, problems }: Props) {
  const { profile } = useAuth()
  const me = profile?.id
  const [mine, setMine] = useState<number | null>(null)
  useEffect(() => {
    if (!me) return
    let alive = true
    listClimbs({ userId: me }).then((c) => { if (alive) setMine(level(c.map((x) => ({ problemId: x.problemId, climbedOn: x.climbedOn, problemGrade: x.grade })), localToday()).current) }, () => {})
    return () => { alive = false }
  }, [me])
  const warm = mine === null ? null : warmupRange(mine)
  const warming = warm !== null && filter.gradeMin === warm[0] && filter.gradeMax === warm[1]
  const setters = [...new Map(problems.filter((p) => !p.is_draft && p.setterName).map((p) => [p.setter_id, p.setterName]))]
    .sort((a, b) => a[1].localeCompare(b[1], 'es'))

  return (
    <>
      {warm && (
        <div className="warm">
          <button type="button" className="warm-chip" aria-pressed={warming}
            onClick={() => onChange(warming ? { gradeMin: undefined, gradeMax: undefined } : { gradeMin: warm[0], gradeMax: warm[1] })}>Fáciles para calentar</button>
          <span className="muted">Para tu nivel {gradeLabel(Math.round(mine!))}: {gradeLabel(warm[0])}{warm[0] !== warm[1] && ` y ${gradeLabel(warm[1])}`}</span>
        </div>
      )}
      <div className="frow"><span>Pared</span><MenuSelect label="Pared" multiple options={walls.map((w) => ({ value: w.id, label: wallName(w, walls) }))} chosen={selected.map((w) => w.id)} onChange={onWalls} /></div>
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
        <MenuSelect label="Repeticiones" chosen={[String(filter.minRepeats ?? '')]} onChange={([v]) => onChange({ minRepeats: number(v!) })}
          options={[{ value: '', label: 'Cualquiera' }, ...[1, 3, 5, 10, 20].map((n) => ({ value: String(n), label: `${n} o más` }))]} />
      </div>
      {setters.length > 0 && (
        <div className="frow">
          <span>Autor</span>
          <MenuSelect label="Autor" chosen={[filter.setterId ?? '']} onChange={([v]) => onChange({ setterId: v || undefined })}
            options={[{ value: '', label: 'Cualquiera' }, ...setters.map(([id, name]) => ({ value: id, label: name }))]} />
        </div>
      )}
      {profile && (
        <div className="frow">
          <span>Hechos</span>
          <MenuSelect label="Hechos" chosen={[filter.done ?? '']} onChange={([v]) => onChange({ done: (v || undefined) as ProblemFilter['done'] })}
            options={[{ value: '', label: 'Todos' }, { value: 'mine', label: 'Hechos' }, { value: 'notMine', label: 'Sin hacer' }]} />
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
