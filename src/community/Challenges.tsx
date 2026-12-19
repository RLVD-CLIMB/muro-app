import { useState } from 'react'
import { PERIODS, PERIOD_NAME, type Challenge, type GroupClimb, type Period } from '../lib/community.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { ChallengeEditor, makeChallenge, progressOf, Ring, statusText, type ChallengeProps } from './ChallengeCard.tsx'

type Props = {
  challenges: Partial<Record<Period, Challenge>>
  onChange: (period: Period, next: Challenge | undefined) => void
  mine: GroupClimb[] | null
  sets: string[]
  today: string
  points?: ChallengeProps['points']
}

/** Mis retos: solo los activos, todos del mismo tamaño. El + añade uno de los que no lo están; para quitarlo, se toca y se desactiva. */
export function ChallengeSet({ challenges, onChange, mine, sets, today, points }: Props) {
  const [editing, setEditing] = useState<Period | null>(null)
  const [adding, setAdding] = useState(false)
  const props = (period: Period): ChallengeProps => ({
    period, challenge: challenges[period], mine, sets, today, points, onChange: (next) => onChange(period, next),
  })
  const active = PERIODS.filter((p) => challenges[p])
  const inactive = PERIODS.filter((p) => !challenges[p])

  return (
    <>
      <div className="title-row">
        <h2 id="retos-titulo">Mis retos</h2>
        <button type="button" className="plus" aria-label="Añadir reto" disabled={inactive.length === 0} onClick={() => setAdding(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
      </div>
      {active.length === 0 && <p className="muted">Todavía no tienes retos activos: pulsa + para añadir uno.</p>}
      <ul className="ring-grid">
        {active.map((period) => {
          const p = props(period)
          const done = progressOf(p)
          const name = PERIOD_NAME[period]
          return (
            <li key={period} aria-label={`Reto ${name.toLowerCase()}`}>
              <button type="button" className="ring-box" onClick={() => setEditing(period)} aria-label={`Reto ${name.toLowerCase()}: ${statusText(p)}`}>
                {done !== null && p.challenge && <Ring done={done} target={p.challenge.target} />}
                <strong>{name}</strong>
                <small>{statusText(p)}</small>
                {p.challenge && done !== null && done >= p.challenge.target && <span className="badge">Conseguido</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {adding && (
        <Sheet title="Añadir un reto" onClose={() => setAdding(false)}>
          <ul className="pick-list">
            {inactive.map((p) => (
              <li key={p}>
                <button type="button" onClick={() => { onChange(p, makeChallenge('bloques', p)); setAdding(false); setEditing(p) }}>{PERIOD_NAME[p]}</button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
      {editing && (
        <Sheet title={`Reto ${PERIOD_NAME[editing].toLowerCase()}`} onClose={() => setEditing(null)}>
          <ChallengeEditor {...props(editing)} />
          <div className="sheet-actions"><button type="button" onClick={() => setEditing(null)}>Listo</button></div>
        </Sheet>
      )}
    </>
  )
}
