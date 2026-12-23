import { useState } from 'react'
import { METRICS, PERIODS, PERIOD_NAME, type Challenge, type GroupClimb, type Period } from '../lib/community.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { ChallengeEditor, makeChallenge, progressOf, statusText, type ChallengeProps } from './ChallengeCard.tsx'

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
      <div className="sec-head"><h2 id="retos-titulo">Mis retos</h2></div>
      {active.length === 0 && <p className="muted">Todavía no tienes retos activos: pulsa «+ Nuevo reto» para añadir uno.</p>}
      <ul className="hscroll">
        {active.map((period, i) => {
          const p = props(period)
          const done = progressOf(p)
          const { metric, target } = p.challenge!
          const month = new Date(`${today}T12:00:00`).toLocaleDateString('es-ES', { month: 'long' })
          const name = metric === 'puntos' ? 'Puntos' : period === 'month' ? month.charAt(0).toUpperCase() + month.slice(1) : PERIOD_NAME[period]
          const percent = done === null || !target ? 0 : Math.min(100, Math.round(done / target * 100))
          return (
            <li key={period} aria-label={`Reto ${PERIOD_NAME[period].toLowerCase()}`}>
              <button type="button" className="reto" data-guia={!inactive.length && i === 0 ? 'reto' : undefined} onClick={() => setEditing(period)} aria-label={`Reto ${PERIOD_NAME[period].toLowerCase()}: ${statusText(p)}`}>
                <span className="ringc" style={{ '--p': percent, ...(percent === 100 && { '--rc': 'var(--ok)' }) } as React.CSSProperties}><span>{done === null ? '…' : `${done}/${target}`}</span></span>
                <strong>{name}</strong>
                <small>{target} {METRICS[metric].unit}</small>
              </button>
            </li>
          )
        })}
        {inactive.length > 0 && <li><button type="button" className="reto add" data-guia="reto" aria-label="Añadir reto" onClick={() => setAdding(true)}>+ Nuevo reto</button></li>}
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
