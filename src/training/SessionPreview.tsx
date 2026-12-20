import type { Exercise, ExerciseLog, PlanDetail } from '../data/training.ts'
import { latestMark, levelWarnings, loadFromTest, orderWarnings, prescriptionText, sessionSummary, SESSION_SECTIONS, sortBySection, type PlannedDay } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { longDate } from './Calendar.tsx'
import { KIND_OF, KindIcon, kindProps } from './kinds.tsx'

/** Una sesión por dentro, antes de hacerla: sus ejercicios en orden y el botón de empezar. */
export function SessionPreview({ day, detail, exercises, marks, level, subtitle, go, backText, onBack, onOpen, onStart, weekDays, onMove }: {
  day: PlannedDay; detail: PlanDetail; exercises: Map<string, Exercise>; marks: ExerciseLog[]; level: string | null
  subtitle?: string; go: string; backText: string; onBack: () => void; onOpen: (x: Exercise) => void; onStart: () => void
  weekDays?: string[]; onMove?: (to: string) => void
}) {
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
      <button type="button" className="back" onClick={onBack}>‹ {backText}</button>
      <h2 className="preview-title">{day.session.title}</h2>
      <p className="muted page-sub">{subtitle ?? `${list.length} ${list.length === 1 ? 'ejercicio' : 'ejercicios'}`}{sum.minutes > 0 && ` · ${sum.minutes} min`}{day.done && ' · hecha ✓'}</p>
      {notes && <p>{notes}</p>}
      {heavy.length > 0 && (
        <p className="warn" role="status">Pide más nivel del que indicas ({heavy.join(', ')}): es una orientación, hazlo solo si tu entrenador lo ve bien.</p>
      )}
      {orderWarnings(known).map((w) => <p key={w} className="warn">Consejo: {w}</p>)}
      <ol className="rows">
        {list.map((e, i) => {
          const x = exercises.get(e.exercise_id)
          const sec = e.section ?? 'principal'
          const heading = sec !== (list[i - 1] ? list[i - 1]!.section ?? 'principal' : '') && (sec !== 'principal' || i > 0)
          return (
            <li key={e.id}>
              <button type="button" className="row" disabled={!x} onClick={() => x && onOpen(x)}>
                <span className="ex-thumb" {...kindProps(KIND_OF[x?.category ?? ''])} aria-hidden="true"><KindIcon kind={KIND_OF[x?.category ?? ''] ?? 'otro'} size={24} /></span>
                <span className="row-txt">
                  {heading && <small className="section-title">{SESSION_SECTIONS[sec as keyof typeof SESSION_SECTIONS] ?? sec}</small>}
                  <b>{x?.name ?? 'Ejercicio'}</b>
                  <small>{text(e)}</small>
                  {e.notes && <small>{e.notes}</small>}
                </span>
                <span className="num" aria-hidden="true">{i + 1}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <button type="button" className="big-button" onClick={onStart}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15L19 12Z" /></svg>{go}
      </button>
      {onMove && weekDays && !day.done && (
        <MenuSelect label="Mover a" text="Pasar a otro día" chosen={[day.date]} options={weekDays.map((d) => ({ value: d, label: longDate(d) }))}
          onChange={([d]) => d && d !== day.date && onMove(d)} />
      )}
    </div>
  )
}
