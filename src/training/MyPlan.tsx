import { useBackable } from '../ui/useBackable.ts'
import { useMemo, useState } from 'react'
import type { Exercise, Plan } from '../data/training.ts'
import { addDays, fingerSessions, fingersBackToBack, mondayOf, planEnd, sessionSummary, type PlannedDay } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { currentPlan, longDate, useTrainingData } from './Calendar.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { PlanEdit } from './PlanEdit.tsx'
import { allDone, KindIcon, kindProps, WeekRow, phaseProps } from './kinds.tsx'
import { SessionPreview } from './SessionPreview.tsx'
import { SessionRun } from './SessionRun.tsx'

const DAYNAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const MONTH = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const short = (d: string) => `${Number(d.slice(8))} ${MONTH[Number(d.slice(5, 7)) - 1]}`
const range = (monday: string) => `${monday.slice(5, 7) === addDays(monday, 6).slice(5, 7) ? Number(monday.slice(8)) : short(monday)}–${short(addDays(monday, 6))}`
const hours = (minutes: number) => `${(minutes / 60).toFixed(1).replace('.', ',')} h`

/** El plan del entrenado: cuatro semanas, en agenda o en calendario, y cada día por dentro. */
export function MyPlan({ plans, clientId, today, level, start, onEdit, onReplaced, readOnly }: {
  plans: Plan[]; clientId: string | null; today: string; level: string | null; start?: string
  /** Quien puede crear planes ve el lápiz; lleva a sus planes cuando el que ve no es suyo. */
  onEdit?: () => void
  /** Al cambiar los días se crea un plan nuevo: hay que volver a leerlos. */
  onReplaced?: () => void
  /** Para que lo vea su entrenador: sin empezar, mover ni editar. Con `session`, solo esa sesión. */
  readOnly?: { session?: string }
}) {
  const { details, marks, exercises, error, reload, refresh, allDays, logOf, move } = useTrainingData(plans, clientId)
  const [editing, setEditing] = useState(false)
  const [chosen, setChosen] = useState<string>()
  const [made, setMade] = useState<string>() // el que ha salido de cambiar los días: puede empezar el lunes que viene
  const [view, setView] = useState<'agenda' | 'calendario'>('agenda')
  // El día abierto desde «Plan» va al historial; el que llega de «Hoy» ya tiene detrás su pantalla
  const [picked, setPicked] = useBackable('dia')
  const [fromToday, setFromToday] = useState(start)
  const closeDay = () => { if (picked) setPicked(null); else setFromToday(undefined) }
  const [page, setPage] = useState(0)
  const [running, setRunning] = useState<PlannedDay | null>(null)
  const [open, setOpen] = useState<Exercise | null>(null)
  const ends = useMemo(() => new Map([...(details?.values() ?? [])].map((d) => [d.plan.id, planEnd(d.plan, d.blocks)])), [details])

  if (error && !details) return <p role="alert" className="error">{error}</p>
  if (!details) return <p className="muted" aria-busy="true">Cargando…</p>
  const plan = (editing ? plans.find((p) => p.id === made && details.has(p.id)) : undefined) ?? plans.find((p) => p.id === chosen) ?? currentPlan(plans, ends, today)
  const detail = plan && details.get(plan.id)
  if (!plan || !detail) return <p className="muted">Todavía no tienes ningún plan.</p>

  const days = allDays.filter((d) => detail.sessions.some((x) => x.id === d.session.id))
  const only = days.filter((x) => x.session.id === readOnly?.session)
  const day = picked ?? fromToday ?? (only.find((x) => x.date >= today) ?? only.at(-1))?.date
  const on = (d: string) => (only.length ? only : days).filter((x) => x.date === d)
  const minutes = (s: PlannedDay) => sessionSummary(detail.exercises.filter((e) => e.session_id === s.session.id)).minutes
  // Cuatro semanas desde la actual; si el plan aún no ha empezado o ya acabó, desde donde tenga algo
  const end = ends.get(plan.id) ?? plan.start_date
  const from = today < plan.start_date ? plan.start_date : today > end ? addDays(end, -21) : today
  const first = addDays(mondayOf(from), page * 28)
  const weeks = [0, 1, 2, 3].map((w) => {
    const monday = addDays(first, w * 7)
    const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    const sessions = dates.flatMap(on)
    return {
      monday, dates, sessions,
      block: days.find((d) => mondayOf(d.scheduledDate) === monday)?.block,
      name: monday === mondayOf(today) ? 'Esta semana' : range(monday),
      total: sessions.reduce((t, s) => t + minutes(s), 0),
      done: sessions.filter((s) => s.done).reduce((t, s) => t + minutes(s), 0),
    }
  })
  const top = Math.max(...weeks.map((w) => w.total), 1)
  const runs: { id: string; name: string; goal: string; color?: number | null; n: number }[] = []
  for (const { block } of weeks) {
    if (!block) continue
    const last = runs.at(-1)
    if (last?.id === block.id) last.n++
    else runs.push({ id: block.id, name: block.name, goal: block.goal, color: block.color, n: 1 })
  }
  const fingers = fingerSessions(detail.exercises, exercises)
  const warning = (monday: string) => {
    const tight = fingersBackToBack(days.filter((x) => mondayOf(x.date) === monday), fingers)
    return tight.length > 0 && <p className="warn" role="status">Dedos dos días seguidos ({tight.map(longDate).join(', ')}): mejor dejar 48 h entre sesiones de dedos.</p>
  }

  return (
    <section className="my-plan" aria-label="Mi plan">
      {error && <p role="alert" className="error">{error}</p>}
      {onEdit && !day && (
        <button type="button" className="pencil" aria-pressed={editing} aria-label={editing ? 'Terminar de editar' : 'Editar mi plan'}
          onClick={() => (plan.owner_id === clientId ? setEditing(!editing) : onEdit())}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={editing ? 'M5 12.5l4.5 4.5L19 7' : 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'} /></svg>
        </button>
      )}
      {editing ? (
        <PlanEdit detail={detail} me={clientId!} today={today} weeks={weeks} onChanged={refresh} onMore={onEdit!}
          onReplaced={(id) => { setMade(id); setChosen(undefined); onReplaced?.() }}
          done={new Set(weeks.flatMap((w) => w.sessions).filter((s) => s.done).map((s) => s.scheduledDate))} />
      ) : day ? (
        <>
          {warning(mondayOf(day))}
          {on(day).length === 0 ? (
            <div className="preview">
              {!readOnly && <div className="nav-top"><button type="button" className="back-nav" onClick={closeDay}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Tu plan</button></div>}
              <h2 className="preview-title">Descanso</h2>
              <p className="muted page-sub">{longDate(day)}</p>
              <p>Ese día toca recuperar.</p>
            </div>
          ) : on(day).map((s) => (
            <SessionPreview key={s.session.id} day={s} detail={detail} exercises={exercises} marks={marks} level={level}
              subtitle={longDate(day)} log={logOf(s)} onOpen={setOpen}
              {...(!readOnly && {
                go: day === today ? (logOf(s)?.partial ? 'Continuar' : 'Empezar') : 'Hacerla ahora', onStart: () => setRunning(s), backText: 'Tu plan', onBack: closeDay,
                weekDays: Array.from({ length: 7 }, (_, i) => addDays(mondayOf(day), i)), onMove: (to: string) => void move(detail.plan.id, s, to),
              })} />
          ))}
        </>
      ) : (
        <>
          <p className="muted plan-range">{`4 semanas · ${short(first)} – ${short(addDays(first, 27))}${runs.length > 1 ? ` · ${runs.map((r) => r.name).join(' → ')}` : ''}`}</p>
          {plans.length > 1 && (
            <MenuSelect label="Plan" chosen={[plan.id]} options={plans.map((p) => ({ value: p.id, label: p.name }))} onChange={([v]) => setChosen(v)} />
          )}
          <div className="seg" role="group" aria-label="Cómo ver el plan">
            <button type="button" aria-pressed={view === 'agenda'} onClick={() => setView('agenda')}>Agenda</button>
            <button type="button" aria-pressed={view === 'calendario'} onClick={() => setView('calendario')}>Calendario</button>
          </div>
          <figure className="card hours v2" aria-label="Horas de entreno por semana">
            <figcaption>Horas por semana</figcaption>
            <ol>
              {weeks.map((w) => (
                <li key={w.monday} {...phaseProps(w.block, 'gris')}>
                  <b>{w.monday === mondayOf(today) && w.done ? `${hours(w.done).replace(' h', '')} de ${hours(w.total)}` : hours(w.total)}</b>
                  <span aria-hidden="true"><i style={{ height: `${(w.total / top) * 100}%` }}><u style={{ height: `${w.total ? (w.done / w.total) * 100 : 0}%` }} /></i></span>
                  <small>{w.monday === mondayOf(today) ? 'Esta' : range(w.monday).replace(/ \D+$/, '')}</small>
                </li>
              ))}
            </ol>
            <div className="leg"><span><i className="hecho" />Hecho</span><span><i className="previsto" />Previsto</span></div>
          </figure>
          {runs.length > 0 && (
            <div className="phase-line">
              {runs.map((r) => <span key={r.id} {...phaseProps(r)} style={{ ...phaseProps(r).style, flex: r.n }}>{r.name}</span>)}
            </div>
          )}
          {warning(mondayOf(today))}
          {(view === 'agenda' ? weeks.slice(0, 1) : weeks).map((w) => (
            <section key={w.monday} className={`plan-week ${view === 'calendario' && w.monday === mondayOf(today) ? 'now' : ''}`}
              {...phaseProps(w.block, 'gris')} aria-label={w.name}>
              <header><strong>{w.name}</strong>{w.block && <span className="phase-badge">{view === 'agenda' && w.sessions.length ? `${w.block.name} · ${w.sessions.filter((s) => s.done).length} de ${w.sessions.length} hechas` : w.block.name}</span>}</header>
              {view === 'calendario' ? <WeekRow label={w.name} days={w.dates} on={on} today={today} onDay={setPicked} />
                : w.sessions.length === 0 ? <p className="muted">Sin sesiones</p> : (
                  <ol className="agenda">
                    {w.dates.flatMap((d, i) => on(d).map((s) => {
                      const done = allDone([s])
                      const min = minutes(s)
                      return (
                        <li key={s.session.id}>
                          <button type="button" aria-current={d === today ? 'date' : undefined} aria-label={`${longDate(d)}: ${s.session.title}${done ? ', hecho' : ''}`}
                            onClick={() => setPicked(d)}>
                            <span className={done ? 'node done' : 'node'} {...kindProps(s.session.kind)}><KindIcon kind={done ? 'hecho' : s.session.kind} size={16} /></span>
                            <span><b>{s.session.title}</b><small>{`${DAYNAMES[i]} ${Number(d.slice(8))}${d === today ? ' · hoy' : min ? ` · ${min} min` : ''}`}</small></span>
                          </button>
                        </li>
                      )
                    }))}
                  </ol>
                )}
            </section>
          ))}
          {view === 'calendario' && <div className="plan-pages">
            <button type="button" className="link" onClick={() => setPage(page - 1)}>4 semanas antes</button>
            <button type="button" className="link" onClick={() => setPage(page + 1)}>4 semanas después</button>
          </div>}
        </>
      )}
      {open && <ExerciseSheet exercise={open} onClose={() => setOpen(null)} />}
      {running && <SessionRun day={running} days={allDays} detail={detail} exercises={exercises} marks={marks} log={logOf(running)} today={today}
        onClose={() => setRunning(null)} onSaved={() => { setRunning(null); reload() }} />}
    </section>
  )
}
