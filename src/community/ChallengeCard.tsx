import { useState } from 'react'
import {
  challengeProgress, metricsFor, METRICS, PERIOD_NAME, periodRange, suggestedTarget,
  type Challenge, type GroupClimb, type Metric, type Period,
} from '../lib/community.ts'
import { FONT_GRADES } from '../lib/grades.ts'

type Props = {
  period: Period
  /** undefined = desactivado */
  challenge: Challenge | undefined
  onChange: (next: Challenge | undefined) => void
  mine: GroupClimb[] | null
  sets: string[]
  today: string
}

const DEFAULT_GRADE = 4 // 6A
const NEEDS_GRADE: Metric[] = ['grado', 'escalera']

const make = (metric: Metric, period: Period, grade = DEFAULT_GRADE): Challenge => ({
  metric, target: suggestedTarget(metric, period), ...(NEEDS_GRADE.includes(metric) ? { grade } : {}),
})

export function ChallengeCard({ period, challenge, onChange, mine, sets, today }: Props) {
  const name = PERIOD_NAME[period]
  // Lo que se está escribiendo: así se puede vaciar el campo antes de poner otra cifra
  const [draft, setDraft] = useState<string | null>(null)
  const done = challenge && mine ? challengeProgress(challenge, mine, sets, periodRange(period, today)) : null
  const achieved = challenge !== undefined && done !== null && done >= challenge.target

  return (
    <li className="challenge" aria-label={`Reto ${name.toLowerCase()}`}>
      <div className="challenge-head">
        <strong>{name}</strong>
        {achieved && <span className="badge">Conseguido</span>}
        <button type="button" role="switch" className="switch" aria-checked={Boolean(challenge)} aria-label={`Reto ${name.toLowerCase()}`}
          onClick={() => onChange(challenge ? undefined : make('bloques', period))} />
      </div>
      {challenge && (
        <>
          <div className="filters">
            <label>
              Medir
              <select value={challenge.metric} onChange={(e) => { setDraft(null); onChange(make(e.target.value as Metric, period, challenge.grade)) }}>
                {metricsFor(period).map((m) => <option key={m} value={m}>{METRICS[m].name}</option>)}
              </select>
            </label>
            {challenge.metric !== 'maximo' && (
              <label>
                Objetivo
                <input type="number" inputMode="numeric" min={1} max={100000} value={draft ?? challenge.target}
                  onChange={(e) => {
                    setDraft(e.target.value)
                    const n = Math.floor(Number(e.target.value))
                    if (n >= 1) onChange({ ...challenge, target: Math.min(n, 100000) })
                  }}
                  onBlur={() => setDraft(null)} />
              </label>
            )}
            {challenge.grade !== undefined && (
              <label>
                {challenge.metric === 'escalera' ? 'Desde el grado' : 'Grado mínimo'}
                <select value={challenge.grade} onChange={(e) => onChange({ ...challenge, grade: Number(e.target.value) })}>
                  {FONT_GRADES.map((g, i) => <option key={g} value={i}>{g}</option>)}
                </select>
              </label>
            )}
          </div>
          {done === null ? <p className="muted" aria-busy="true">Calculando…</p> : (
            <>
              <progress max={challenge.target} value={Math.min(done, challenge.target)} aria-label={`Avance del reto ${name.toLowerCase()}`} />
              <p className="muted">{done} de {challenge.target} {METRICS[challenge.metric].unit}</p>
            </>
          )}
        </>
      )}
    </li>
  )
}
