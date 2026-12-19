import type { GradePoints } from '../lib/league.ts'
import { useState } from 'react'
import {
  challengeProgress, metricsFor, METRICS, PERIOD_NAME, periodRange, suggestedTarget,
  type Challenge, type GroupClimb, type Metric, type Period,
} from '../lib/community.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'

export type ChallengeProps = {
  period: Period
  /** undefined = desactivado */
  challenge: Challenge | undefined
  onChange: (next: Challenge | undefined) => void
  mine: GroupClimb[] | null
  sets: string[]
  today: string
  /** Los puntos por grado del administrador */
  points?: GradePoints
}

const DEFAULT_GRADE = 4 // 6A
const NEEDS_GRADE: Metric[] = ['grado', 'escalera']

export const makeChallenge = (metric: Metric, period: Period, grade = DEFAULT_GRADE): Challenge => ({
  metric, target: suggestedTarget(metric, period), ...(NEEDS_GRADE.includes(metric) ? { grade } : {}),
})

/** Cuánto lleva de su reto (null mientras se calcula o si no hay reto) */
export function progressOf({ period, challenge, mine, sets, today, points }: ChallengeProps): number | null {
  return challenge && mine ? challengeProgress(challenge, mine, sets, periodRange(period, today), points) : null
}

/** Anillo de avance: decorativo, el dato también va escrito debajo */
export function Ring({ done, target, size, bare }: { done: number; target: number; size?: number; bare?: boolean }) {
  const r = 26
  const c = 2 * Math.PI * r
  const f = target > 0 ? Math.min(1, done / target) : 0
  return (
    <svg viewBox="0 0 64 64" className="ring" aria-hidden="true" style={size ? { width: size, height: size } : undefined}>
      <circle cx="32" cy="32" r={r} />
      {f > 0 && <circle cx="32" cy="32" r={r} className="on" strokeDasharray={`${f * c} ${c}`} />}
      {!bare && <text x="32" y="36">{Math.round(f * 100)}%</text>}
    </svg>
  )
}

export const statusText = (p: ChallengeProps) => {
  const done = progressOf(p)
  if (!p.challenge) return 'Sin activar'
  return done === null ? 'Calculando…' : `${done} de ${p.challenge.target} ${METRICS[p.challenge.metric].unit}`
}

/** Activar, medir y objetivo de un reto: va dentro de una hoja */
export function ChallengeEditor(props: ChallengeProps) {
  const { period, challenge, onChange } = props
  const name = PERIOD_NAME[period]
  // Lo que se está escribiendo: así se puede vaciar el campo antes de poner otra cifra
  const [draft, setDraft] = useState<string | null>(null)
  const done = progressOf(props)
  const achieved = challenge !== undefined && done !== null && done >= challenge.target

  return (
    <div className="challenge" aria-label={`Reto ${name.toLowerCase()}`}>
      <div className="challenge-head">
        <strong>Activar este reto</strong>
        {achieved && <span className="badge">Conseguido</span>}
        <button type="button" role="switch" className="switch" aria-checked={Boolean(challenge)} aria-label={`Reto ${name.toLowerCase()}`}
          onClick={() => onChange(challenge ? undefined : makeChallenge('bloques', period))} />
      </div>
      {challenge && (
        <>
          <div className="editor-ring">
            {done !== null && <Ring done={done} target={challenge.target} size={96} />}
            <progress className="sr-only" max={challenge.target} value={Math.min(done ?? 0, challenge.target)} aria-label={`Avance del reto ${name.toLowerCase()}`} />
            <p className="muted">{statusText(props)}</p>
          </div>
          <div className="filters">
            <label>
              Medir
              <MenuSelect label="Medir" chosen={[challenge.metric]} options={metricsFor(period).map((m) => ({ value: m, label: METRICS[m].name }))}
                onChange={([v]) => { setDraft(null); onChange(makeChallenge(v as Metric, period, challenge.grade)) }} />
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
                <MenuSelect label={challenge.metric === 'escalera' ? 'Desde el grado' : 'Grado mínimo'} chosen={[String(challenge.grade)]} options={FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))}
                  onChange={([v]) => onChange({ ...challenge, grade: Number(v) })} />
              </label>
            )}
          </div>
        </>
      )}
    </div>
  )
}
