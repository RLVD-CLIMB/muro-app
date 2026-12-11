import { useEffect, useState } from 'react'
import { getAthlete, listClimbLogs, saveAthlete, type Athlete, type PlanDetail, type SessionLog } from '../data/training.ts'
import { heavyWeekend } from '../lib/climbing.ts'
import { weekend, WEEKEND_CHOICES, type WeekendChoice } from '../lib/onboarding.ts'
import { mondayOf, weekdayOf, type PlannedDay } from '../lib/training.ts'
import { adjustWeek } from './adjustWeek.ts'

/**
 * La roca del fin de semana, solo en el plan que preparó la app: el jueves pregunta si sales
 * y el lunes, si lo apuntado fue mucho, ofrece suavizar la sesión.
 */
export function Weekend({ detail, days, logs, me, today, onChanged }: {
  detail: PlanDetail; days: PlannedDay[]; logs: SessionLog[]; me: string; today: string; onChanged: () => void
}) {
  const [athlete, setAthlete] = useState<Athlete | null>(null)
  const [heavy, setHeavy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const monday = mondayOf(today)
  const weekday = weekdayOf(today)
  useEffect(() => { getAthlete().then(setAthlete).catch(() => {}) }, [])
  useEffect(() => {
    if (weekday === 0) listClimbLogs(me).then((l) => setHeavy(heavyWeekend(l, monday))).catch(() => {})
  }, [me, monday, weekday])

  if (!athlete || athlete.planId !== detail.plan.id) return null
  const thisWeek = days.find((d) => mondayOf(d.scheduledDate) === monday)
  if (!thisWeek) return null
  const hard = days.some((d) => d.date === today && !d.done && d.session.kind !== 'movilidad')
  const ask = (weekday === 3 || weekday === 4) && weekend(athlete.answers) && athlete.weekend !== monday
  const soften = weekday === 0 && heavy && hard && athlete.monday !== monday
  if (!ask && !soften) return null

  function answer(choice: WeekendChoice | 'suave' | 'igual') {
    setBusy(true)
    setError(null)
    const next = choice === 'suave' || choice === 'igual' ? { ...athlete!, monday } : { ...athlete!, weekend: monday }
    const change = choice === 'igual' ? Promise.resolve() : adjustWeek(detail, thisWeek!, logs, athlete!.answers, choice, weekday)
    change.then(() => saveAthlete(next)).then(() => { setAthlete(next); setBusy(false); if (choice !== 'igual') onChanged() })
      .catch(() => { setError('No se pudo cambiar la semana'); setBusy(false) })
  }
  return (
    <div className="card weekend" role="group" aria-label={ask ? '¿Sales a roca este finde?' : 'El finde fue cargado'}>
      <strong>{ask ? '¿Sales a roca este finde?' : 'El finde fue cargado'}</strong>
      <p className="muted">{ask ? 'Ajusto el resto de la semana para que llegues fresco.' : '¿Cambio la sesión de hoy por una suave de movilidad?'}</p>
      <div className="chips">
        {ask ? Object.entries(WEEKEND_CHOICES).map(([k, label]) => <button key={k} type="button" disabled={busy} onClick={() => answer(k as WeekendChoice)}>{label}</button>)
          : (
            <>
              <button type="button" disabled={busy} onClick={() => answer('suave')}>Sí, suave</button>
              <button type="button" disabled={busy} onClick={() => answer('igual')}>No, la hago igual</button>
            </>
          )}
      </div>
      {ask && <p className="muted">Si no sales, te pongo una sesión el sábado.</p>}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  )
}
