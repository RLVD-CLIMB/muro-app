import { useCallback, useEffect, useMemo, useState } from 'react'
import { getPlan, listExerciseLogs, listExercises, listSessionLogs, moveClientSession, saveSessionLog, type Exercise, type ExerciseLog, type Plan, type PlanDetail, type SessionLog } from '../data/training.ts'
import { phaseOf, addDays, fingerSessions, fingersBackToBack, monthGrid, mondayOf, planDays, planEnd, levelWarnings, orderWarnings, prescriptionText, SESSION_SECTIONS, exercisesOf, weekdayOf, type PlannedDay } from '../lib/training.ts'
import { effortWord } from '../lib/session.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { onPendingChange } from '../data/pendingQueue.ts'
import { withPending } from './pendingSessions.ts'
import { SessionRun } from './SessionRun.tsx'

const SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const dayNum = (d: string) => Number(d.slice(8))
export const longDate = (d: string) => `${SHORT[weekdayOf(d)]} ${dayNum(d)} de ${MONTHS[Number(d.slice(5, 7)) - 1]!.toLowerCase()}`
const shiftMonth = (m: string, by: number) => {
  const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + by
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}

/** El plan que toca: el que está en marcha hoy; si no, el próximo; si no, el último. */
export function currentPlan(plans: Plan[], ends: Map<string, string>, today: string): Plan | undefined {
  const running = plans.find((p) => p.start_date <= today && (ends.get(p.id) ?? p.start_date) >= today)
  const next = [...plans].filter((p) => p.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date))[0]
  return running ?? next ?? plans[0]
}

type View = 'dia' | 'semana' | 'mes'

/** Lo que tiene apuntado una persona, con lo que aún espera por enviarse. Sin persona (una plantilla, un grupo), nada. */
async function logsOf(clientId: string | null) {
  if (!clientId) return { logs: [], marks: [] }
  const [logs, marks] = await Promise.all([listSessionLogs(clientId), listExerciseLogs(clientId)])
  return withPending(clientId, logs, marks)
}

/** Planes, registro y marcas de un entrenado: lo que usan su calendario y el panel de su entrenador (`coach`). */
export function useTrainingData(plans: Plan[], clientId: string | null, coach = false) {
  const [details, setDetails] = useState<Map<string, PlanDetail>>()
  const [logs, setLogs] = useState<SessionLog[]>([])
  const [marks, setMarks] = useState<ExerciseLog[]>([])
  const [exercises, setExercises] = useState<Map<string, Exercise>>(new Map())
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0) // sube al cambiar un plan, para volver a leerlo

  useEffect(() => {
    let alive = true
    Promise.all([Promise.all(plans.map((p) => getPlan(p.id))), logsOf(clientId), listExercises()])
      .then(([ds, seen, xs]) => {
        if (!alive) return
        setDetails(new Map(ds.filter((d): d is PlanDetail => Boolean(d)).map((d) => [d.plan.id, d])))
        setLogs(seen.logs)
        setMarks(seen.marks)
        setExercises(new Map(xs.map((x) => [x.id, x])))
      })
      .catch(() => { if (alive) setError('No se pudo cargar el plan') })
    return () => { alive = false }
  }, [plans, clientId, version])
  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  const reload = useCallback(() => logsOf(clientId)
    .then((seen) => { setLogs(seen.logs); setMarks(seen.marks) })
    .catch(() => setError('No se pudo cargar el plan')), [clientId])
  // Al enviarse lo que esperaba, se lee lo que ha quedado guardado
  useEffect(() => onPendingChange(() => { void reload() }), [reload])
  /** Todas las sesiones de todos sus planes, con lo hecho y lo movido. */
  const allDays = useMemo(() => [...(details?.values() ?? [])].flatMap((d) =>
    planDays(d.plan, d.blocks, d.sessions, logs.filter((l) => l.plan_id === d.plan.id))), [details, logs])
  const logOf = (s: PlannedDay) => logs.find((l) => l.plan_session_id === s.session.id && l.week === s.planWeek)
  /** Dice si se ha movido. */
  async function move(planId: string, s: PlannedDay, to: string): Promise<boolean> {
    setError(null)
    try {
      if (coach) await moveClientSession(clientId!, s.session.id, s.planWeek, to)
      else await saveSessionLog({ plan_id: planId, plan_session_id: s.session.id, week: s.planWeek, scheduled_date: s.scheduledDate,
        date: to, done: false }, logOf(s)?.id)
      await reload()
      return true
    } catch {
      setError('No se pudo mover la sesión')
      return false
    }
  }
  return { details, logs, marks, exercises, error, setError, reload, refresh, allDays, logOf, move }
}
export type TrainingLoad = ReturnType<typeof useTrainingData>

/** Lo que le toca al entrenado: por día, semana o mes. Quien lo mira como entrenador (`coach`) no hace sesiones, y mueve solo las de sus planes. */
export function Calendar({ plans, data, today, start = today, coach, level }: { plans: Plan[]; data: TrainingLoad; today: string; start?: string; coach?: string; level?: string | null }) {
  const readOnly = Boolean(coach)
  const { details, marks, exercises, error, reload, logOf, move } = data
  const [running, setRunning] = useState<PlannedDay | null>(null)
  const [chosen, setChosen] = useState<string>()
  const [view, setView] = useState<View>('dia')
  const [date, setDate] = useState(start)
  const [open, setOpen] = useState<Exercise | null>(null)

  const ends = useMemo(() => new Map([...(details?.values() ?? [])].map((d) => [d.plan.id, planEnd(d.plan, d.blocks)])), [details])
  const plan = plans.find((p) => p.id === chosen) ?? currentPlan(plans, ends, today)
  const detail = plan && details?.get(plan.id)
  const days = useMemo(() => data.allDays.filter((d) => detail?.sessions.some((x) => x.id === d.session.id)), [data.allDays, detail])

  if (error && !details) return <p role="alert" className="error">{error}</p>
  if (!details) return <p className="muted" aria-busy="true">Cargando…</p>
  if (!plan || !detail) return <p className="muted">{readOnly ? 'Sin plan asignado.' : 'Todavía no tienes ningún plan.'}</p>

  const on = (d: string) => days.filter((x) => x.date === d)
  const blockAt = (d: string) => days.find((x) => mondayOf(x.scheduledDate) === mondayOf(d))
  const go = (d: string, v: View = 'dia') => { setDate(d); setView(v) }
  const step = view === 'dia' ? 1 : 7
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(date), i))
  // El entrenador mueve lo que falta: de hoy en adelante, también a la semana que viene
  const monday = mondayOf(date)
  const canMove = !readOnly || (plan.owner_id === coach && monday >= mondayOf(today))
  const moveTo = readOnly ? Array.from({ length: 7 }, (_, i) => addDays(monday > today ? monday : today, i)) : weekDays
  const tight = fingersBackToBack(days.filter((x) => mondayOf(x.date) === mondayOf(date)), fingerSessions(detail.exercises, exercises))

  return (
    <section className="calendar" aria-label={readOnly ? 'Su plan' : 'Mi plan'}>
      {plans.length > 1 && (
        <MenuSelect label="Plan" chosen={[plan.id]} options={plans.map((p) => ({ value: p.id, label: p.name }))} onChange={([v]) => setChosen(v)} />
      )}
      <div className="seg" role="group" aria-label="Vista">
        {(['dia', 'semana', 'mes'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{{ dia: 'Día', semana: 'Semana', mes: 'Mes' }[v]}</button>
        ))}
      </div>

      {view !== 'mes' && (
        <div className="cal-nav">
          <button type="button" className="link" aria-label="Anterior" onClick={() => setDate(addDays(date, -step))}>‹</button>
          <strong>{view === 'dia' ? longDate(date) : `Semana del ${longDate(mondayOf(date))}`}</strong>
          <button type="button" className="link" aria-label="Siguiente" onClick={() => setDate(addDays(date, step))}>›</button>
        </div>
      )}
      {view !== 'mes' && date !== today && <button type="button" className="link" onClick={() => setDate(today)}>Hoy</button>}

      {error && <p role="alert" className="error">{error}</p>}
      {view !== 'mes' && tight.length > 0 && (
        <p className="warn" role="status">Dedos dos días seguidos ({tight.map(longDate).join(', ')}): mejor dejar 48 h entre sesiones de dedos.</p>
      )}

      {view === 'dia' && <Day readOnly={readOnly} sessions={on(date)} detail={detail} exercises={exercises} weekDays={moveTo} logOf={logOf} level={level ?? null}
        onOpen={setOpen} onStart={readOnly ? undefined : setRunning} onMove={canMove ? async (s, to) => { if (await move(detail.plan.id, s, to)) setDate(to) } : undefined} />}

      {view === 'semana' && (
        <>
          {blockAt(date) && <p className="muted">{blockAt(date)!.block.name} · semana {blockAt(date)!.blockWeek} de {blockAt(date)!.block.weeks}</p>}
          <ul className="cal-week" aria-label="Semana" data-fase={blockAt(date) && phaseOf(blockAt(date)!.block.goal)}>
            {weekDays.map((d) => (
              <li key={d} className={d === today ? 'today' : ''}>
                <span>{SHORT[weekdayOf(d)]} {dayNum(d)}</span>
                {on(d).length === 0 ? <span className="muted">Descanso</span> : on(d).map((s) => (
                  <button key={s.session.id} type="button" className={`kind-${s.session.kind}`} onClick={() => go(d)}>
                    {s.session.title}{s.done && <span aria-label=" hecha"> ✓</span>}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}

      {view === 'mes' && <Month month={date.slice(0, 7)} today={today} on={on} blockAt={blockAt}
        onMonth={(by) => setDate(`${shiftMonth(date.slice(0, 7), by)}-01`)} onDay={(d) => go(d)} />}

      {open && <ExerciseSheet exercise={open} onClose={() => setOpen(null)} />}
      {running && <SessionRun day={running} days={data.allDays} detail={detail} exercises={exercises} marks={marks} log={logOf(running)} today={today}
        onClose={() => setRunning(null)} onSaved={() => { setRunning(null); reload() }} />}
    </section>
  )
}

export function Day({ readOnly, sessions, detail, exercises, weekDays, logOf, level, onOpen, onStart, onMove }: {
  readOnly?: boolean; sessions: PlannedDay[]; detail: PlanDetail; exercises: Map<string, Exercise>; weekDays: string[]; level: string | null
  logOf: (s: PlannedDay) => SessionLog | undefined
  onOpen: (x: Exercise) => void; onStart?: (s: PlannedDay) => void; onMove?: (s: PlannedDay, to: string) => void
}) {
  if (sessions.length === 0) return <div className="card"><h2>Descanso</h2><p className="muted">Hoy toca recuperar.</p></div>
  return (
    <>
      {sessions.map((s) => {
        const notes = detail.sessions.find((x) => x.id === s.session.id)?.notes
        const log = logOf(s)
        const mover = onMove && !s.done && (
          <MenuSelect label="Mover a" text="Mover a otro día" chosen={[s.date]} options={weekDays.map((d) => ({ value: d, label: longDate(d) }))}
            onChange={([d]) => d && d !== s.date && onMove(s, d)} />
        )
        return (
          <article key={s.session.id} className={`card session kind-${s.session.kind}`} data-fase={phaseOf(s.block.goal)}>
            <h2>{s.session.title}</h2>
            <p className="muted">{s.block.name} · semana {s.blockWeek} de {s.block.weeks}{s.moved && ' · movida'}{s.done && ' · hecha ✓'}{log?.partial && ' · a medias'}
              {s.done && log?.rpe != null && ` · ${effortWord(log.rpe)}`}</p>
            {!onStart && mover /* el entrenador viene a esto: arriba, sin bajar por los ejercicios */}
            {notes && <p>{notes}</p>}
            {s.done && log?.comment && <p className="muted">«{log.comment}»</p>}
            {(() => {
              const list = exercisesOf(detail.exercises, s)
              const done = list.flatMap((e) => { const x = exercises.get(e.exercise_id); return x ? [x] : [] })
              const heavy = levelWarnings(done, level)
              return (
                <>
                  {heavy.length > 0 && (
                    <p className="warn" role="status">{readOnly
                      ? `Pide más nivel del que tiene (${heavy.join(', ')}).`
                      : `Pide más nivel del que indicas (${heavy.join(', ')}): es una orientación, hazlo solo si tu entrenador lo ve bien.`}</p>
                  )}
                  {orderWarnings(done).map((w) => <p key={w} className="warn">Consejo: {w}</p>)}
                  <ol className="session-exercises">
                    {list.map((e, i) => {
                      const x = exercises.get(e.exercise_id)
                      const sec = e.section ?? 'principal'
                      const heading = sec !== (list[i - 1] ? list[i - 1]!.section ?? 'principal' : '') && (sec !== 'principal' || i > 0)
                      return (
                        <li key={e.id}>
                          {heading && <span className="muted section-title">{SESSION_SECTIONS[sec as keyof typeof SESSION_SECTIONS] ?? sec}</span>}
                          <button type="button" className="link" disabled={!x} onClick={() => x && onOpen(x)}>{x?.name ?? 'Ejercicio'}</button>
                          <p className="muted">{prescriptionText(e)}</p>
                          {e.notes && <p className="muted">{e.notes}</p>}
                        </li>
                      )
                    })}
                  </ol>
                </>
              )
            })()}
            {onStart && <div className="row-buttons">
              <button type="button" className={s.done ? 'secondary' : ''} onClick={() => onStart(s)}>{s.done ? 'Repetir sesión' : log?.partial ? 'Continuar sesión' : 'Empezar sesión'}</button>
              {mover}
            </div>}
          </article>
        )
      })}
    </>
  )
}

function Month({ month, today, on, blockAt, onMonth, onDay }: {
  month: string; today: string; on: (d: string) => PlannedDay[]; blockAt: (d: string) => PlannedDay | undefined
  onMonth: (by: number) => void; onDay: (d: string) => void
}) {
  const title = `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`
  const weeks = monthGrid(month)
  const blocks = weeks.map((w) => blockAt(w[0]!)?.block)
  return (
    <>
      <div className="cal-nav">
        <button type="button" className="link" aria-label="Mes anterior" onClick={() => onMonth(-1)}>‹</button>
        <strong>{title}</strong>
        <button type="button" className="link" aria-label="Mes siguiente" onClick={() => onMonth(1)}>›</button>
      </div>
      <table className="cal-month" role="grid" aria-label={title}>
        <thead><tr>{SHORT.map((d) => <th key={d} scope="col">{d[0]}</th>)}</tr></thead>
        <tbody>
          {weeks.map((week, i) => {
            const block = blocks[i]
            return (
              <tr key={week[0]} data-fase={block && phaseOf(block.goal)} title={block?.name}>
                {week.map((d) => {
                  const s = on(d)
                  return (
                    <td key={d} role="gridcell" aria-label={`${dayNum(d)}${s.length ? `: ${s.map((x) => x.session.title).join(', ')}` : ''}`}
                      className={[d.slice(0, 7) !== month && 'out', d === today && 'today'].filter(Boolean).join(' ')}>
                      <button type="button" onClick={() => onDay(d)}>
                        {dayNum(d)}
                        <span className="dots" aria-hidden="true">{s.map((x) => <i key={x.session.id} className={x.done ? 'done' : ''} />)}</span>
                      </button>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      <ul className="cal-legend" aria-label="Fases del mes">
        {[...new Map(blocks.flatMap((b) => (b ? [[b.id, b] as const] : []))).values()]
          .map((b) => <li key={b.id} data-fase={phaseOf(b.goal)}>{b.name}</li>)}
      </ul>
    </>
  )
}
