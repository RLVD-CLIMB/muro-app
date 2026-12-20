import type { Exercise, ExerciseLog, PlanDetail } from '../data/training.ts'
import { latestMark, levelWarnings, loadFromTest, prescriptionText, sessionSummary, sortBySection, phaseOf, SESSION_SECTIONS, type PlannedDay } from '../lib/training.ts'
import { useState } from 'react'
import { Sheet } from '../ui/Sheet.tsx'
import { KIND_OF, KindIcon, kindProps } from './kinds.tsx'

const dayName = (date: string) => {
  const t = new Date(`${date}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }).replace(',', '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Una sesión por dentro, antes de hacerla: sus ejercicios en orden y el botón de empezar. */
export function SessionPreview({ day, detail, exercises, marks, level, subtitle, go, backText, onBack, onOpen, onStart, weekDays, onMove }: {
  day: PlannedDay; detail: PlanDetail; exercises: Map<string, Exercise>; marks: ExerciseLog[]; level: string | null
  subtitle?: string; go: string; backText: string; onBack: () => void; onOpen: (x: Exercise) => void; onStart: () => void
  weekDays?: string[]; onMove?: (to: string) => void
}) {
  const [moving, setMoving] = useState<string | null>(null)
  const list = sortBySection(detail.exercises.filter((e) => e.session_id === day.session.id))
  const sum = sessionSummary(list)
  const known = list.flatMap((e) => exercises.get(e.exercise_id) ?? [])
  const heavy = levelWarnings(known, level)
  const notes = detail.sessions.find((x) => x.id === day.session.id)?.notes
  /** Con un test hecho, la carga se dice en kilos y no en tanto por ciento. */
  const text = (e: (typeof list)[number]) => {
    const test = e.load_pct != null && e.test_exercise_id ? latestMark(marks, e.test_exercise_id) : null
    const all = prescriptionText(e)
    return test ? all.replace(`${e.load_pct} % del test`, `${loadFromTest(e.load_pct!, test.value)} kg`) : all
  }
  return (
    <div className="preview">
      <div className="nav-top">
        <button type="button" className="back-nav" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{backText}</button>
      </div>
      <div data-fase={phaseOf(day.block.goal)}><span className="phase-badge">{`Semana ${day.blockWeek} de ${day.block.weeks} · ${day.block.name}`}</span></div>
      <h2 className="preview-title">{day.session.title}</h2>
      <p className="muted page-sub">{[subtitle ?? dayName(day.date), sum.minutes > 0 && `${sum.minutes} min`, `${list.length} ${list.length === 1 ? 'ejercicio' : 'ejercicios'}`, day.done && 'hecha ✓'].filter(Boolean).join(' · ')}</p>
      {notes && <p>{notes}</p>}
      {heavy.length > 0 && (
        <p className="warn" role="status">Pide más nivel del que indicas ({heavy.join(', ')}): es una orientación, hazlo solo si tu entrenador lo ve bien.</p>
      )}
      <ol className="rows ex-rows" aria-label="Ejercicios">
        {list.map((e, i) => {
          const x = exercises.get(e.exercise_id)
          // Las secciones son parte del método de planificación: solo salen si la sesión tiene más de una
          const sec = e.section ?? 'principal'
          const heading = sec !== (list[i - 1] ? list[i - 1]!.section ?? 'principal' : '') && (sec !== 'principal' || i > 0)
          return (
            <li key={e.id}>
              <button type="button" className="row" disabled={!x} onClick={() => x && onOpen(x)}>
                <span className="ex-thumb" {...kindProps(KIND_OF[x?.category ?? ''])} aria-hidden="true"><KindIcon kind={KIND_OF[x?.category ?? ''] ?? 'otro'} size={24} /></span>
                <span className="row-txt">
                  {heading && <small className="section-title">{SESSION_SECTIONS[sec as keyof typeof SESSION_SECTIONS] ?? sec}</small>}
                  <b>{x?.name ?? 'Ejercicio'}</b>
                  <small>{[text(e), e.notes].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="num" aria-hidden="true">{i + 1}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {onMove && weekDays && !day.done && (
        <button type="button" className="secondary move-btn" onClick={() => setMoving(day.date)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14v14H5zM5 10h14M9 3v5M15 3v5" /></svg>Mover a otro día
        </button>
      )}
      <button type="button" className="big-button today-go" onClick={onStart}>{go}</button>
      {moving && onMove && weekDays && (
        <Sheet title="Mover a otro día" onClose={() => setMoving(null)}>
          <p className="sub">{`Elige el día al que pasa «${day.session.title}». El resto de la semana no cambia.`}</p>
          <div className="chips44" role="group" aria-label="Día al que pasa">
            {weekDays.map((d) => <button key={d} type="button" aria-pressed={moving === d} onClick={() => setMoving(d)}>{dayName(d)}</button>)}
          </div>
          <div className="sheet-actions">
            <button type="button" disabled={moving === day.date} onClick={() => { onMove(moving); setMoving(null) }}>{moving === day.date ? 'Elige otro día' : `Mover al ${dayName(moving).toLowerCase()}`}</button>
            <button type="button" className="link" onClick={() => setMoving(null)}>Cancelar</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
