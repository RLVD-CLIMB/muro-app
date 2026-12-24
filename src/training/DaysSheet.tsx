import { useEffect, useState } from 'react'
import { getAthlete, type Athlete, type PlanDetail } from '../data/training.ts'
import { cutMonday } from '../lib/replan.ts'
import { WEEKDAYS } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { moveDays, rebuild } from './replacePlan.ts'

/** Qué días se entrena. Si el plan lo preparó la app, pregunta si rehacerlo entero. */
export function DaysSheet({ detail, me, today, done, onClose, onChanged }: {
  detail: PlanDetail; me: string; today: string; done: Set<string>; onClose: () => void; onChanged: (id?: string) => void
}) {
  const now = [...new Set(detail.sessions.filter((s) => s.week === null).map((s) => s.weekday))].sort((a, b) => a - b)
  const [days, setDays] = useState(now)
  const [athlete, setAthlete] = useState<Athlete | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { getAthlete().then(setAthlete).catch(() => {}) }, [])
  const auto = athlete?.planId === detail.plan.id
  const cut = cutMonday(today, detail.plan.start_date, done)
  const same = days.length === now.length && days.every((d) => now.includes(d))

  function apply(remake: boolean) {
    setBusy(true)
    setError(null)
    const sorted = [...days].sort((a, b) => a - b)
    const action = remake ? rebuild(detail, me, cut, { ...athlete!, answers: { ...athlete!.answers, dias: sorted } }) : moveDays(detail, me, cut, sorted)
    action.then(onChanged).catch(() => { setError('No se pudo cambiar el plan'); setBusy(false) })
  }
  return (
    <Sheet title={asking ? '¿Reestructuro el plan?' : 'Días de entreno'} onClose={onClose}>
      {asking ? (
        <>
          <p className="muted">{`Pasas a ${days.length} ${days.length === 1 ? 'día' : 'días'} por semana. Puedo repartirlo todo otra vez, o solo cambiar de día lo que ya tienes.`}</p>
          <button type="button" className="big-button" disabled={busy} onClick={() => apply(true)}>Sí, reestructúralo</button>
          <button type="button" className="ghost" disabled={busy} onClick={() => apply(false)}>No, solo cambiar los días</button>
        </>
      ) : (
        <>
          <p className="muted">Cambia desde ahora; lo que ya has hecho se queda.</p>
          <div className="chips days" role="group" aria-label="Días de entreno">
            {WEEKDAYS.map((name, d) => (
              <button key={name} type="button" aria-label={name} aria-pressed={days.includes(d)}
                onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{'LMXJVSD'[d]}</button>
            ))}
          </div>
          <button type="button" className="big-button" disabled={busy || same || days.length === 0} onClick={() => (auto ? setAsking(true) : apply(false))}>Guardar</button>
        </>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      <button type="button" className="link" onClick={onClose}>Cancelar</button>
    </Sheet>
  )
}
