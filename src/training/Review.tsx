import { useEffect, useState } from 'react'
import { listClimbs } from '../data/community.ts'
import { getAthlete, listClimbLogs, saveAthlete, type Athlete, type ExerciseLog, type Exercise, type PlanDetail, type SessionLog } from '../data/training.ts'
import { gradeLabel } from '../lib/grades.ts'
import { QUESTIONS, visible, withDerived, type Answers } from '../lib/onboarding.ts'
import { cutMonday } from '../lib/replan.ts'
import { review } from '../lib/review.ts'
import { addDays, compliance, markText, progressSeries, type PlannedDay } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { QuestionField } from './QuestionField.tsx'
import { rebuild } from './replacePlan.ts'

/** El repaso de cada mes: lo que cambia de un mes a otro. La molestia hay que contestarla siempre. */
const CHECKIN: (keyof Answers)[] = ['peso', 'sueno', 'estres', 'dolor', 'sesiones']
const GOAL_KEYS: (keyof Answers)[] = ['metaTipo', 'metaGrado', 'fechaMeta']
const byKey = (keys: (keyof Answers)[]) => QUESTIONS.filter((q) => keys.includes(q.key))

/** Cada cuatro semanas, en el plan que preparó la app: qué has hecho y cómo quedan las cuatro siguientes. */
export function Review({ detail, days, logs, marks, exercises, me, today, onChanged }: {
  detail: PlanDetail; days: PlannedDay[]; logs: SessionLog[]; marks: ExerciseLog[]; exercises: Map<string, Exercise>
  me: string; today: string; onChanged: () => void
}) {
  const [athlete, setAthlete] = useState<Athlete | null>(null)
  const [open, setOpen] = useState(false)
  const [climbed, setClimbed] = useState<{ days: number; top: number | null; sport: number | null }>()
  const [fresh, setFresh] = useState<Partial<Answers>>({})
  const [newGoal, setNewGoal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const from = addDays(today, -27)
  useEffect(() => { getAthlete().then(setAthlete).catch(() => {}) }, [])

  const due = athlete?.planId === detail.plan.id && today >= addDays(athlete.reviewed ?? detail.plan.start_date, 28)
  useEffect(() => {
    if (!open) return
    // Cuenta lo apuntado a mano y lo encadenado en el muro
    Promise.all([listClimbLogs(me), listClimbs({ userId: me, from })]).then(([all, wall]) => {
      const recent = all.filter((l) => l.date >= from)
      const sent = [...recent.filter((l) => l.kind === 'bloque').flatMap((l) => l.items.filter((i) => i.s).map((i) => i.g)), ...wall.map((w) => w.grade)]
      const rope = recent.filter((l) => l.kind !== 'bloque').flatMap((l) => l.items.filter((i) => i.s).map((i) => i.g))
      const max = (list: number[]) => (list.length ? Math.max(...list) : null)
      setClimbed({ days: new Set([...recent.map((l) => l.date), ...wall.map((w) => w.climbedOn)]).size, top: max(sent), sport: max(rope) })
    }).catch(() => setError('No se pudo cargar lo que has escalado'))
  }, [open, me, from])
  if (!athlete || !due) return null
  // Lo de siempre viene ya puesto; solo la molestia hay que contestarla
  const current: Partial<Answers> = { peso: athlete.answers.peso, sueno: athlete.answers.sueno, estres: athlete.answers.estres, sesiones: athlete.answers.sesiones, ...fresh }
  const pain = current.dolor
  const merged = withDerived({ ...athlete.answers, ...current, dolor: pain ?? athlete.answers.dolor }, today)

  const done = compliance(days, logs, today)
  const measured = [...exercises.values()].filter((x) => x.is_test).flatMap((x) => {
    const series = progressSeries(marks, x.id)
    const last = series.at(-1)
    return last && last.date >= from ? [{ x, last, before: series.at(-2) }] : []
  })
  const tests = measured.map(({ x, last, before }) => `${x.name}: ${before ? `${markText(x.measure, before.value)} → ` : ''}${markText(x.measure, last.value)}`)
  // Mejorar es subir una marca o encadenar algo más duro que la vez anterior
  const previous = athlete.history?.at(-1)?.top
  const compared = [
    ...measured.flatMap(({ last, before }) => (before ? [last.value > before.value] : [])),
    ...(climbed?.top != null && previous != null ? [climbed.top > previous] : []),
  ]
  const improved = compared.length ? compared.some(Boolean) : null
  const pullups = measured.find(({ x }) => x.name === 'Test de dominadas seguidas')?.last.value
  const hangKg = measured.find(({ x }) => x.name === 'Test máximo de dedos 20 mm')?.last.value
  const result = climbed && pain !== undefined
    ? review(merged, { ...done, topGrade: climbed.top, sport: climbed.sport, pullups, hangKg, improved }, athlete.history, today)
    : null

  function finish(apply: boolean) {
    setBusy(true)
    setError(null)
    const month = { dias: athlete!.answers.dias, carga: athlete!.answers.carga ?? 0, improved, top: climbed!.top }
    const next = { ...athlete!, answers: apply ? result!.answers : merged, reviewed: today, history: [...(athlete!.history ?? []), month].slice(-6) }
    const cut = cutMonday(today, detail.plan.start_date, logs.filter((l) => l.done).map((l) => l.date))
    ;(apply ? rebuild(detail, me, cut, next) : saveAthlete(next))
      .then(() => { setOpen(false); setAthlete(null); if (apply) onChanged() })
      .catch(() => { setError('No se pudo guardar la revisión'); setBusy(false) })
  }
  return (
    <div className="card weekend">
      <strong>Toca repasar el mes</strong>
      <p className="muted">Miro lo que has hecho y preparo las próximas cuatro semanas.</p>
      <button type="button" className="ghost" onClick={() => setOpen(true)}>Ver mi mes</button>
      {open && (
        <Sheet title="Tu mes" onClose={() => setOpen(false)}>
          <ul>
            <li>{`Sesiones: ${done.done} de ${done.due}`}</li>
            {done.rpe != null && <li>{`Esfuerzo medio: ${String(done.rpe).replace('.', ',')} sobre 10`}</li>}
            {climbed && <li>{`Días de escalada: ${climbed.days}${climbed.top != null ? ` · lo más duro, ${gradeLabel(climbed.top)}` : ''}`}</li>}
            {tests.map((t) => <li key={t}>{t}</li>)}
          </ul>
          {byKey(CHECKIN).filter((q) => visible(athlete.answers).includes(q)).map((q) => (
            <QuestionField key={q.key} q={q} a={current} className="chips" onChange={(v) => setFresh({ ...fresh, [q.key]: v })} />
          ))}
          <div className="question" role="group" aria-label="¿Sigues con el mismo objetivo?">
            <h3>¿Sigues con el mismo objetivo?</h3>
            <div className="chips">
              <button type="button" aria-pressed={!newGoal} onClick={() => setNewGoal(false)}>Sí</button>
              <button type="button" aria-pressed={newGoal} onClick={() => setNewGoal(true)}>Lo cambio</button>
            </div>
          </div>
          {newGoal && byKey(GOAL_KEYS).filter((q) => !q.skip?.({ ...athlete.answers, ...current })).map((q) => (
            <QuestionField key={q.key} q={q} a={{ ...athlete.answers, ...current }} className="chips" onChange={(v) => setFresh({ ...fresh, [q.key]: v })} />
          ))}
          {result && (
            <>
              <h3>Para las próximas 4 semanas</h3>
              <ul>{result.changes.map((c) => <li key={c}>{c}</li>)}</ul>
              <button type="button" className="big-button" disabled={busy} onClick={() => finish(true)}>Preparar las 4 semanas</button>
              <button type="button" className="link" disabled={busy} onClick={() => finish(false)}>Dejarlo como está</button>
            </>
          )}
          {error && <p role="alert" className="error">{error}</p>}
        </Sheet>
      )}
    </div>
  )
}
