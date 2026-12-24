import type { Exercise, ExerciseLog, PlanDetail, SessionLog } from '../data/training.ts'
import { doneText, effortOf, effortWord } from '../lib/session.ts'
import { latestMark, levelWarnings, loadFromTest, prescriptionText, sessionSummary, exercisesOf, SESSION_SECTIONS, type PlannedDay } from '../lib/training.ts'
import { useState } from 'react'
import { Sheet } from '../ui/Sheet.tsx'
import { Miniature } from './anim/Miniature.tsx'
import { phaseProps } from './kinds.tsx'

const dayName = (date: string) => {
  const t = new Date(`${date}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }).replace(',', '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Elegir el día al que pasa una sesión. */
export function MoveSheet({ title, from, days, onMove, onClose }: { title: string; from: string; days: string[]; onMove: (to: string) => void; onClose: () => void }) {
  const [to, setTo] = useState(from)
  return (
    <Sheet title="Mover a otro día" onClose={onClose}>
      <p className="sub">{`Elige el día al que pasa «${title}». El resto de la semana no cambia.`}</p>
      <div className="chips44" role="group" aria-label="Día al que pasa">
        {days.map((d) => <button key={d} type="button" aria-pressed={to === d} onClick={() => setTo(d)}>{dayName(d)}</button>)}
      </div>
      <div className="sheet-actions">
        <button type="button" disabled={to === from} onClick={() => { onMove(to); onClose() }}>{to === from ? 'Elige otro día' : `Mover al ${dayName(to).toLowerCase()}`}</button>
        <button type="button" className="link" onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}

/** Una sesión por dentro: antes, sus ejercicios en orden y el botón de empezar; después, lo que se hizo. */
export function SessionPreview({ day, detail, exercises, marks, level, log, subtitle, go, backText, onBack, onOpen, onStart, weekDays, onMove }: {
  day: PlannedDay; detail: PlanDetail; exercises: Map<string, Exercise>; marks: ExerciseLog[]; level: string | null
  /** Lo apuntado, si está hecha */
  log?: SessionLog; subtitle?: string; onOpen: (x: Exercise) => void
  /** Quien solo mira (su entrenador) no la empieza ni la mueve, y vuelve con la flecha de su pantalla */
  go?: string; onStart?: () => void; backText?: string; onBack?: () => void
  weekDays?: string[]; onMove?: (to: string) => void
}) {
  const [moving, setMoving] = useState(false)
  const list = exercisesOf(detail.exercises, day)
  const sum = sessionSummary(list)
  const known = list.flatMap((e) => exercises.get(e.exercise_id) ?? [])
  const heavy = levelWarnings(known, level)
  const notes = detail.sessions.find((x) => x.id === day.session.id)?.notes
  /** Con un test hecho, la carga se dice en kilos y no en tanto por ciento. */
  const text = (e: (typeof list)[number]) => {
    const test = e.load_pct != null && e.test_exercise_id ? latestMark(marks, e.test_exercise_id) : null
    return prescriptionText(test ? { ...e, load_pct: null, load_kg: loadFromTest(e.load_pct!, test.value) } : e)
  }
  const markOf = (e: (typeof list)[number]) => marks.find((m) => log && m.session_log_id === log.id && m.session_exercise_id === e.id)
  return (
    <div className={onBack ? 'preview' : 'preview dentro'}>
      {onBack && <div className="nav-top">
        <button type="button" className="back-nav" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{backText}</button>
      </div>}
      <div {...phaseProps(day.block)}><span className="phase-badge">{`Semana ${day.blockWeek} de ${day.block.weeks} · ${day.block.name}`}</span></div>
      <h2 className="preview-title">{day.session.title}</h2>
      <p className="muted page-sub">{[subtitle ?? dayName(day.date), ...(day.done ? ['hecha ✓', log?.rpe != null && effortWord(log.rpe)]
        : [sum.minutes > 0 && `${sum.minutes} min`, `${list.length} ${list.length === 1 ? 'ejercicio' : 'ejercicios'}`])].filter(Boolean).join(' · ')}</p>
      {notes && <p>{notes}</p>}
      {heavy.length > 0 && !day.done && (
        <p className="warn" role="status">Pide más nivel del que indicas ({heavy.join(', ')}): es una orientación, hazlo solo si tu entrenador lo ve bien.</p>
      )}
      <ol className="rows ex-rows" aria-label="Ejercicios">
        {list.map((e, i) => {
          const x = exercises.get(e.exercise_id)
          const mark = markOf(e)
          // Las secciones son parte del método de planificación: solo salen si la sesión tiene más de una
          const sec = e.section ?? 'principal'
          const heading = sec !== (list[i - 1] ? list[i - 1]!.section ?? 'principal' : '') && (sec !== 'principal' || i > 0)
          return (
            <li key={e.id}>
              <button type="button" className="row" disabled={!x} onClick={() => x && onOpen(x)}>
                <Miniature name={x?.name} category={x?.category} />
                <span className="row-txt">
                  {heading && <small className="section-title">{SESSION_SECTIONS[sec as keyof typeof SESSION_SECTIONS] ?? sec}</small>}
                  <b>{x?.name ?? 'Ejercicio'}</b>
                  <small>{!day.done ? [text(e), e.notes].filter(Boolean).join(' · ') : mark ? doneText(e, mark, x?.measure ?? 'libre') : 'Sin apuntar'}</small>
                </span>
                {!day.done ? <span className="num" aria-hidden="true">{i + 1}</span> : mark?.rpe != null && <span className="res">{effortOf(mark.rpe)[1]}</span>}
              </button>
            </li>
          )
        })}
      </ol>
      {onMove && weekDays && !day.done && (
        <button type="button" className="secondary move-btn" onClick={() => setMoving(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14v14H5zM5 10h14M9 3v5M15 3v5" /></svg>Mover a otro día
        </button>
      )}
      {day.done && log?.comment && <div className="dijiste"><small>Lo que escribiste</small>{log.comment}</div>}
      {onStart && <button type="button" className={`big-button ${day.done ? 'secondary' : 'today-go'}`} onClick={onStart}>{day.done ? 'Repetir la sesión' : go}</button>}
      {moving && onMove && weekDays && <MoveSheet title={day.session.title} from={day.date} days={weekDays} onMove={onMove} onClose={() => setMoving(false)} />}
    </div>
  )
}
