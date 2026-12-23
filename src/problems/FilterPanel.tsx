import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listClimbs } from '../data/community.ts'
import type { ProblemListItem } from '../data/problems.ts'
import type { PublishedWall } from '../data/wallsApi.ts'
import { FONT_GRADES, gradeLabel, warmupRange } from '../lib/grades.ts'
import { level } from '../lib/progress.ts'
import { localToday } from '../lib/today.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import type { ProblemFilter } from './filters.ts'
import { GradeRange } from './GradeRange.tsx'

type Props = {
  filter: ProblemFilter
  onChange: (patch: Partial<ProblemFilter>) => void
  onClear: () => void
  count: number
  walls: PublishedWall[]
  selected: PublishedWall[]
  onWalls: (ids: string[]) => void
  problems: ProblemListItem[]
}

function Seg<T>({ label, options, value, onPick, className = '' }: { label: string; options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void; className?: string }) {
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={text} type="button" aria-pressed={value === v} onClick={() => onPick(v)}>{text}</button>)}
    </div>
  )
}

/** Los filtros en su sitio: arriba cuántos quedan (siempre, para que nada se mueva), y cada cosa una sola vez. */
export function FilterPanel({ filter, onChange, onClear, count, walls, selected, onWalls, problems }: Props) {
  const { profile } = useAuth()
  const me = profile?.id
  const [mine, setMine] = useState<number | null>(null)
  useEffect(() => {
    if (!me) return
    let alive = true
    listClimbs({ userId: me }).then((c) => { if (alive) setMine(level(c.map((x) => ({ problemId: x.problemId, climbedOn: x.climbedOn, problemGrade: x.grade })), localToday()).current) }, () => {})
    return () => { alive = false }
  }, [me])
  const top = FONT_GRADES.length - 1
  const range = (min: number, max: number) => ({ gradeMin: Math.max(0, min), gradeMax: Math.min(top, max) })
  const warm = mine === null ? null : warmupRange(mine)
  const now = mine === null ? null : Math.round(mine)
  const quick = now === null || !warm ? [] : [
    { label: 'Mi nivel ±1', patch: range(now - 1, now + 1) },
    { label: 'Para calentar', patch: range(warm[0], warm[1]) },
    { label: 'Retos +1 +2', patch: range(now + 1, now + 2) },
  ]
  const active = [filter.gradeMin ?? filter.gradeMax, filter.minStars, filter.setterId ?? filter.setterText, filter.done, filter.feet, filter.sharing, filter.minRepeats].filter((x) => x !== undefined).length
  const [author, setAuthor] = useState(filter.setterText ?? '')
  const chosenAuthor = filter.setterId && problems.find((p) => p.setter_id === filter.setterId)?.setterName

  return (
    <div className="tidy">
      {/* Siempre está y siempre mide lo mismo: mover el grado no mueve la pantalla */}
      <div className="t-count" role="status">
        <strong>{count} {count === 1 ? 'bloque' : 'bloques'}</strong>
        <button type="button" className="link" disabled={!active} onClick={() => { setAuthor(''); onClear() }}>Quitar filtros{active ? ` (${active})` : ''}</button>
      </div>
      <section className="t-card">
        <h3>Grado</h3>
        <GradeRange min={filter.gradeMin} max={filter.gradeMax} onChange={onChange} />
        {quick.length > 0 && (
          <div className="t-quick" role="group" aria-label="Atajos de grado">
            {quick.map(({ label, patch }) => {
              const on = filter.gradeMin === patch.gradeMin && filter.gradeMax === patch.gradeMax
              return (
                <button key={label} type="button" aria-pressed={on} onClick={() => onChange(on ? { gradeMin: undefined, gradeMax: undefined } : patch)}>
                  {label}<small>{gradeLabel(patch.gradeMin)}{patch.gradeMax !== patch.gradeMin && `–${gradeLabel(patch.gradeMax)}`}</small>
                </button>
              )
            })}
          </div>
        )}
      </section>
      <section className="t-card">
        {profile && <div className="t-row"><h3>Hechos</h3><Seg label="Hechos" value={filter.done} onPick={(done) => onChange({ done })} options={[[undefined, 'Todos'], ['notMine', 'Sin hacer'], ['mine', 'Hechos']] as const} /></div>}
        <div className="t-row"><h3>Orden</h3><MenuSelect label="Orden" chosen={[filter.sort]} onChange={([v]) => onChange({ sort: v as ProblemFilter['sort'], random: undefined })}
          options={[{ value: 'newest', label: 'Más recientes' }, { value: 'popular', label: 'Más populares' }, { value: 'grade', label: 'De fácil a difícil' }, { value: 'gradeDesc', label: 'De difícil a fácil' }]} /></div>
      </section>
      <details className="t-card t-more">
        <summary>Más filtros <span className="muted">Estrellas, autor, reglas…</span></summary>
        <div className="t-row"><h3>Estrellas</h3><Seg label="Estrellas" value={filter.minStars} onPick={(minStars) => onChange({ minStars })} options={[[undefined, 'Todas'], [3, '3+'], [4, '4+'], [5, '5']] as const} /></div>
        <div className="t-row"><h3>Autor</h3>
          {chosenAuthor ? <button type="button" className="t-author" aria-label={`Quitar autor ${chosenAuthor}`} onClick={() => onChange({ setterId: undefined })}>{chosenAuthor} ✕</button>
            : <input type="search" aria-label="Autor" placeholder="Escribe su nombre" autoComplete="off" value={author}
              onChange={(e) => { setAuthor(e.target.value); onChange({ setterText: e.target.value.trim().length >= 3 ? e.target.value.trim() : undefined }) }} />}
        </div>
        <div className="t-row"><h3>Pies</h3><Seg label="Pies" value={filter.feet} onPick={(feet) => onChange({ feet })} options={[[undefined, 'Todos'], ['free', 'Libres'], ['marked', 'Marcados']] as const} /></div>
        <div className="t-row"><h3>Compartir</h3><Seg label="Compartir presa" value={filter.sharing} onPick={(sharing) => onChange({ sharing })} options={[[undefined, 'Todos'], ['allowed', 'Sí'], ['forbidden', 'No']] as const} /></div>
        <div className="t-row"><h3>Repetido</h3><MenuSelect label="Repeticiones" chosen={[String(filter.minRepeats ?? '')]} onChange={([v]) => onChange({ minRepeats: v ? Number(v) : undefined })}
          options={[{ value: '', label: 'Da igual' }, ...[1, 3, 5, 10, 20].map((n) => ({ value: String(n), label: n === 1 ? '1 vez o más' : `${n} veces o más` }))]} /></div>
        <div className="t-row"><h3>Montaje</h3><MenuSelect label="Montaje" multiple options={walls.map((w) => ({ value: w.id, label: w.name }))} chosen={selected.map((w) => w.id)} onChange={onWalls} /></div>
      </details>
    </div>
  )
}
