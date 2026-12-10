import { useMemo, useState } from 'react'
import type { Exercise, Plan, PlanDetail } from '../data/training.ts'
import { addDays, levelWarnings, mondayOf, phaseOf, planEnd, sessionSummary, type PlannedDay } from '../lib/training.ts'
import { currentPlan, longDate, useTrainingData } from './Calendar.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { WeekRow } from './kinds.tsx'
import { SessionPreview } from './SessionPreview.tsx'
import { SessionRun } from './SessionRun.tsx'

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** La pantalla de Hoy: la semana de un vistazo, lo que toca y el botón de empezar. */
export function Today({ plans, clientId, today, level, onDay }: {
  plans: Plan[]; clientId: string; today: string; level: string | null; onDay: (date: string) => void
}) {
  const { details, marks, exercises, error, reload, allDays, logOf, move } = useTrainingData(plans, clientId)
  const [running, setRunning] = useState<PlannedDay | null>(null)
  const [open, setOpen] = useState<Exercise | null>(null)
  const [list, setList] = useState(false)
  const ends = useMemo(() => new Map([...(details?.values() ?? [])].map((d) => [d.plan.id, planEnd(d.plan, d.blocks)])), [details])

  if (error && !details) return <p role="alert" className="error">{error}</p>
  if (!details) return <p className="muted" aria-busy="true">Cargando…</p>
  const plan = currentPlan(plans, ends, today)
  const detail: PlanDetail | undefined = plan && details.get(plan.id)
  if (!detail) return <p className="muted">Todavía no tienes ningún plan.</p>

  const days = allDays.filter((d) => detail.sessions.some((x) => x.id === d.session.id))
  const on = (d: string) => days.filter((x) => x.date === d)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(today), i))
  const week = days.find((d) => mondayOf(d.scheduledDate) === mondayOf(today))
  const todays = on(today)
  const next = days.filter((d) => d.date > today && !d.done).sort((a, b) => a.date.localeCompare(b.date))[0]
  const exercisesOf = (s: PlannedDay) => detail.exercises.filter((e) => e.session_id === s.session.id)

  return (
    <section className="today" aria-label="Hoy">
      {error && <p role="alert" className="error">{error}</p>}
      {list && todays.map((s) => (
        <SessionPreview key={s.session.id} day={s} detail={detail} exercises={exercises} marks={marks} level={level}
          go={s.done ? 'Repetir' : logOf(s)?.partial ? 'Continuar' : 'Empezar'} backText="Volver" onBack={() => setList(false)} onOpen={setOpen}
          onStart={() => setRunning(s)} weekDays={weekDays} onMove={(to) => move(detail.plan.id, s, to)} />
      ))}
      {!list && (
        <div className="week-card" data-fase={week && phaseOf(week.block.goal)}>
          <p><strong>Esta semana</strong>{week && <span>{week.block.name}</span>}</p>
          <WeekRow label="Esta semana" days={weekDays} on={on} today={today} onDay={onDay} />
        </div>
      )}

      {todays.length === 0 && (
        <div className="today-card" data-fase={week && phaseOf(week.block.goal)}>
          <h2>Descanso</h2>
          <p className="muted">Hoy toca recuperar.</p>
          {next && <p>{`Lo próximo: ${longDate(next.date)} · ${next.session.title}`}</p>}
        </div>
      )}

      {!list && todays.map((s) => {
        const mine = exercisesOf(s)
        const sum = sessionSummary(mine)
        const heavy = levelWarnings(mine.flatMap((e) => exercises.get(e.exercise_id) ?? []), level)
        const log = logOf(s)
        return (
          <div key={s.session.id} className="today-session">
            <div className="today-card" data-fase={phaseOf(s.block.goal)}>
              <span className="phase-badge">{`Semana ${s.blockWeek} de ${s.block.weeks} · ${s.block.name}`}</span>
              <h2>{s.session.title}</h2>
              {sum.minutes > 0 && <p className="today-time">{`${sum.minutes} min`}</p>}
              {sum.exercises > 0 && <p className="muted">{count(sum.exercises, 'ejercicio') + (sum.sets ? ` · ${count(sum.sets, 'serie')}` : '')}</p>}
              {s.done && <p className="muted">{`Hecha ✓${log?.rpe != null ? ` · esfuerzo ${log.rpe}/10` : ''}`}</p>}
              {!s.done && log?.partial && <p className="muted">A medias</p>}
            </div>
            {heavy.length > 0 && (
              <p className="warn" role="status">Pide más nivel del que indicas ({heavy.join(', ')}): es una orientación, hazlo solo si tu entrenador lo ve bien.</p>
            )}
            <button type="button" className={s.done ? 'today-go secondary' : 'today-go'} onClick={() => setRunning(s)}>
              {s.done ? 'Repetir' : log?.partial ? 'Continuar' : 'Empezar'}
            </button>
          </div>
        )
      })}

      {!list && todays.length > 0 && (
        <button type="button" className="link today-list" onClick={() => setList(true)}>Ver los ejercicios</button>
      )}

      {open && <ExerciseSheet exercise={open} onClose={() => setOpen(null)} />}
      {running && <SessionRun day={running} detail={detail} exercises={exercises} marks={marks} log={logOf(running)} today={today}
        onClose={() => setRunning(null)} onSaved={() => { setRunning(null); reload() }} />}
    </section>
  )
}
