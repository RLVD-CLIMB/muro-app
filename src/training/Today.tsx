import { Fragment, useMemo, useState } from 'react'
import type { Exercise, Plan, PlanDetail } from '../data/training.ts'
import { effortWord, missedKey, missedSession } from '../lib/session.ts'
import { addDays, fingerSessions, levelWarnings, mondayOf, phaseOf, planEnd, sessionSummary, type PlannedDay } from '../lib/training.ts'
import { useBackable } from '../ui/useBackable.ts'
import { currentPlan, longDate, useTrainingData } from './Calendar.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { WeekRow } from './kinds.tsx'
import { Review } from './Review.tsx'
import { MoveSheet, SessionPreview } from './SessionPreview.tsx'
import { SessionRun } from './SessionRun.tsx'
import { Weekend } from './Weekend.tsx'

const weekday = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long' })
/** Los avisos quitados, de sesiones que se quedaron sin hacer: se recuerdan en el móvil. */
const DROPPED = 'spraywall-sin-hacer'
const dropped = () => JSON.parse(localStorage.getItem(DROPPED) ?? '[]') as string[]

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** La pantalla de Hoy: la semana de un vistazo, lo que toca y el botón de empezar. */
export function Today({ plans, clientId, today, level, onDay, onReplaced }: {
  plans: Plan[]; clientId: string; today: string; level: string | null; onDay: (date: string) => void
  /** La revisión mensual crea un plan nuevo. */
  onReplaced: () => void
}) {
  const { details, logs, marks, exercises, error, reload, refresh, allDays, logOf, move } = useTrainingData(plans, clientId)
  const [running, setRunning] = useState<PlannedDay | null>(null)
  const [open, setOpen] = useState<{ x: Exercise; send: { owner: string; detail?: string } } | null>(null)
  /** La fecha cuyos ejercicios se están mirando */
  const [list, setList] = useBackable('ejercicios')
  const [gone, setGone] = useState(dropped)
  const [moving, setMoving] = useState<PlannedDay | null>(null)
  const ends = useMemo(() => new Map([...(details?.values() ?? [])].map((d) => [d.plan.id, planEnd(d.plan, d.blocks)])), [details])

  if (error && !details) return <p role="alert" className="error">{error}</p>
  if (!details) return <p className="muted" aria-busy="true">Cargando…</p>
  const plan = currentPlan(plans, ends, today)
  if (!plan || !details.get(plan.id)) return <p className="muted">Todavía no tienes ningún plan.</p>

  // Salen las sesiones de todos los planes (el del grupo y el propio, por ejemplo)
  const days = allDays
  const detailOf = (s: PlannedDay): PlanDetail => [...details.values()].find((d) => d.sessions.some((x) => x.id === s.session.id))!
  const on = (d: string) => days.filter((x) => x.date === d)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(today), i))
  const week = days.find((d) => mondayOf(d.scheduledDate) === mondayOf(today))
  const todays = on(today)
  const next = days.filter((d) => d.date > today && !d.done).sort((a, b) => a.date.localeCompare(b.date))[0]
  const exercisesOf = (s: PlannedDay) => detailOf(s).exercises.filter((e) => e.session_id === s.session.id)

  const missed = missedSession(days, today, new Set([...gone, ...logs.filter((l) => l.partial).map((l) => `${l.plan_session_id}|${l.week}`)]),
    fingerSessions([...details.values()].flatMap((d) => d.exercises), exercises))
  const drop = (s: PlannedDay) => {
    const all = [...gone, missedKey(s)].slice(-20)
    setGone(all)
    localStorage.setItem(DROPPED, JSON.stringify(all))
  }
  const missing = missed && (() => {
    const { day, to } = missed, { title } = day.session
    const name = day.date === addDays(today, -1) ? `Ayer no hiciste «${title}»` : `Te falta «${title}», del ${weekday(day.date)}`
    const when = to === today ? 'hoy' : to === addDays(today, 1) ? 'mañana' : to && weekday(to)
    return (
      <div className="falta" role="group" aria-label={name}>
        <p><b>{name}</b><span>{!when ? 'Esta semana no queda un buen hueco.' : `${to! <= addDays(today, 1) ? when[0]!.toUpperCase() + when.slice(1) : `El ${when}`} lo tienes libre.`}</span></p>
        <div className="dos-b">
          {to && <button type="button" className={to === today ? '' : 'secondary'} onClick={() => void move(detailOf(day).plan.id, day, to)}>{`Pasar ${to <= addDays(today, 1) ? 'a' : 'al'} ${when}`}</button>}
          <button type="button" className="secondary" onClick={() => setMoving(day)}>Otro día</button>
        </div>
        <button type="button" className="x" aria-label="Quitar el aviso" onClick={() => drop(day)}>×</button>
      </div>
    )
  })()

  return (
    <section className="today" aria-label="Hoy">
      {error && <p role="alert" className="error">{error}</p>}
      {list && on(list).map((s) => (
        <SessionPreview key={s.session.id} day={s} detail={detailOf(s)} exercises={exercises} marks={marks} level={level}
          log={logOf(s)} go={logOf(s)?.partial ? 'Continuar' : 'Empezar'} backText="Hoy" onBack={() => setList(null)} onOpen={(x, kilos) => setOpen({ x, send: { owner: detailOf(s).plan.owner_id, detail: kilos } })}
          onStart={() => setRunning(s)} weekDays={weekDays} onMove={(to) => { void move(detailOf(s).plan.id, s, to); if (on(list).length === 1) setList(null) }} />
      ))}
      {!list && (
        <div className="week-card" data-fase={week && phaseOf(week.block.goal)}>
          <p><strong>Esta semana</strong>{week && <span>{week.block.name}</span>}</p>
          <WeekRow label="Esta semana" days={weekDays} on={on} today={today} onDay={onDay} />
        </div>
      )}

      {!list && [...details.values()].filter((d) => d.plan.owner_id === clientId).map((d) => {
        const own = { detail: d, me: clientId, today, days: days.filter((x) => d.sessions.some((s) => s.id === x.session.id)), logs: logs.filter((l) => l.plan_id === d.plan.id) }
        return (
          <Fragment key={d.plan.id}>
            <Review {...own} marks={marks} exercises={exercises} onChanged={onReplaced} />
            <Weekend {...own} onChanged={() => { refresh(); void reload() }} />
          </Fragment>
        )
      })}

      {!list && todays.length === 0 && (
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
              <h2>{sum.exercises > 0
                ? <button type="button" className="card-open" onClick={() => setList(today)}>{s.session.title}</button>
                : s.session.title}</h2>
              {sum.minutes > 0 && !s.done && <p className="today-time">{`${sum.minutes} min`}</p>}
              {sum.exercises === 0 && !s.done && <p className="free-note">Hoy no hay ejercicios marcados: hazla a tu ritmo.</p>}
              {sum.exercises > 0 && !s.done && <p className="muted">{count(sum.exercises, 'ejercicio') + (sum.sets ? ` · ${count(sum.sets, 'serie')}` : '')}<span aria-hidden="true"> ›</span></p>}
              {s.done && <p className="muted">{`Hecha ✓${log?.rpe != null ? ` · ${effortWord(log.rpe)}` : ''}`}</p>}
              {!s.done && log?.partial && <p className="muted">A medias</p>}
            </div>
            {heavy.length > 0 && (
              <p className="warn" role="status">Pide más nivel del que indicas ({heavy.join(', ')}): es una orientación, hazlo solo si tu entrenador lo ve bien.</p>
            )}
            {s.done && sum.exercises > 0
              ? <button type="button" className="today-go secondary" onClick={() => setList(today)}>Ver lo que hiciste</button>
              : <button type="button" className={s.done ? 'today-go secondary' : 'today-go'} onClick={() => setRunning(s)}>
                {s.done ? 'Repetir' : log?.partial ? 'Continuar' : sum.exercises === 0 ? 'Marcar como hecha' : 'Empezar'}
              </button>}
          </div>
        )
      })}

      {!list && missing}

      {!list && !todays.some((s) => exercisesOf(s).length > 0) && next && (
        <button type="button" className="link today-list" onClick={() => setList(next.date)}>{`Ver la sesión del ${weekday(next.date)} ›`}</button>
      )}

      {moving && <MoveSheet title={moving.session.title} from={moving.date} days={Array.from({ length: 7 }, (_, i) => addDays(today, i))}
        onMove={(to) => void move(detailOf(moving).plan.id, moving, to)} onClose={() => setMoving(null)} />}
      {open && <ExerciseSheet exercise={open.x} send={open.send} onClose={() => setOpen(null)} />}
      {running && <SessionRun day={running} days={allDays} detail={detailOf(running)} exercises={exercises} marks={marks} log={logOf(running)} today={today}
        onClose={() => setRunning(null)} onSaved={() => { setRunning(null); reload() }} />}
    </section>
  )
}
