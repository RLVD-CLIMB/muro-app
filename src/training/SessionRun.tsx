import { useEffect, useState } from 'react'
import { logAscent } from '../data/ascents.ts'
import { deleteSessionMarks, listWallProblems, saveExerciseLog, saveSessionLog, type Exercise, type ExerciseLog, type PlanDetail, type SessionLog } from '../data/training.ts'
import { FONT_GRADES, GRADE_OPTIONS } from '../lib/grades.ts'
import { latestMark, loadFromTest, type PlannedDay, MEASURE_UNIT, prescriptionText, shortDate, timerSteps, wallProblemsFor, type WallProblem } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { MarkInput } from './MarkInput.tsx'
import { Timer } from './Timer.tsx'

type Entry = { value: string; rpe: number | null; note: string }
const EMPTY: Entry = { value: '', rpe: null, note: '' }

function Rpe({ value, onChange, label }: { value: number | null; onChange: (v: number) => void; label: string }) {
  return (
    <div className="rpe" role="group" aria-label={label}>
      {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
        <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}>{n}</button>
      ))}
    </div>
  )
}

/** Los bloques del muro que pide el ejercicio. Encadenar uno lo apunta como ascensión normal (cuenta en la comunidad). */
function WallProblems({ problems, sent, onSent }: { problems: WallProblem[]; sent: string[]; onSent: (p: WallProblem, grade: number) => void }) {
  const [rating, setRating] = useState<{ id: string; grade: number } | null>(null)
  const [all, setAll] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const FEW = 6
  async function log(p: WallProblem, stars: number, grade: number) {
    setError(null)
    try {
      await logAscent({ problemId: p.id, stars, grade })
      setRating(null)
      onSent(p, grade)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo apuntar la ascensión')
    }
  }
  if (problems.length === 0) return <p className="muted">No hay bloques de ese grado en la pared activa.</p>
  return (
    <section className="wall-problems" aria-label="Bloques del muro">
      <h3>Bloques del muro</h3>
      <ul className="plain-list">
        {(all ? problems : problems.slice(0, FEW)).map((p) => (
          <li key={p.id}>
            <span><strong>{p.name}</strong> <span className="muted">{FONT_GRADES[p.grade]}</span></span>
            {sent.includes(p.id) ? <span className="muted">Encadenado ✓</span>
              : rating?.id === p.id ? (
                <span className="stars">
                  <MenuSelect label={`Tu grado para ${p.name}`} chosen={[String(rating.grade)]} options={GRADE_OPTIONS}
                    onChange={([g]) => g && setRating({ id: p.id, grade: Number(g) })} />
                  <span role="group" aria-label={`Estrellas para ${p.name}`}>
                    {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`} onClick={() => log(p, n, rating.grade)}>{n}★</button>)}
                  </span>
                </span>
              ) : <button type="button" className="secondary" onClick={() => setRating({ id: p.id, grade: p.grade })}>Encadenado</button>}
          </li>
        ))}
      </ul>
      {!all && problems.length > FEW && <button type="button" className="link" onClick={() => setAll(true)}>Ver los {problems.length}</button>}
      {error && <p role="alert" className="error">{error}</p>}
      <p className="muted">Se apunta como una ascensión normal: sale en el bloque y en la comunidad.</p>
    </section>
  )
}

/** Hacer la sesión: ejercicio a ejercicio con su temporizador, y al final apuntar marcas, esfuerzo y comentario. */
export function SessionRun({ day, detail, exercises, marks, log, today, onClose, onSaved }: {
  day: PlannedDay; detail: PlanDetail; exercises: Map<string, Exercise>; marks: ExerciseLog[]; log?: SessionLog; today: string
  onClose: () => void; onSaved: () => void
}) {
  const list = detail.exercises.filter((e) => e.session_id === day.session.id)
  const [i, setI] = useState(0)
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const [rpe, setRpe] = useState<number | null>(null)
  const [comment, setComment] = useState('')
  const [info, setInfo] = useState<Exercise | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wall, setWall] = useState<WallProblem[]>()
  const [sent, setSent] = useState<string[]>([]) // encadenados en esta sesión, para no apuntarlos dos veces
  const [savedId, setSavedId] = useState(log?.id) // si falla a medias, el reintento actualiza la misma sesión
  const needsWall = list.some((e) => e.problem_ids.length > 0 || e.grade_min != null || e.grade_max != null)
  useEffect(() => {
    if (!needsWall) return
    let alive = true
    listWallProblems().then((w) => { if (alive) setWall(w) }).catch(() => { if (alive) setWall([]) })
    return () => { alive = false }
  }, [needsWall])
  const se = list[i]
  const x = se && exercises.get(se.exercise_id)
  const entry = (se && entries[se.id]) ?? EMPTY
  const set = (patch: Partial<Entry>) => se && setEntries({ ...entries, [se.id]: { ...entry, ...patch } })
  // Lo encadenado sube la marca del ejercicio si es su mejor grado
  const sentGrade = (id: string, grade: number) => setEntries((old) => {
    const e = old[id] ?? EMPTY
    return { ...old, [id]: { ...e, value: e.value !== '' && Number(e.value) >= grade ? e.value : String(grade) } }
  })

  async function finish() {
    setBusy(true)
    setError(null)
    try {
      const saved = await saveSessionLog({
        plan_id: detail.plan.id, plan_session_id: day.session.id, week: day.planWeek, scheduled_date: day.scheduledDate,
        date: today, done: true, rpe, comment: comment.trim(),
      }, savedId)
      setSavedId(saved.id)
      await deleteSessionMarks(saved.id)
      for (const e of list) {
        const v = entries[e.id]
        if (!v || (v.value === '' && v.rpe == null && !v.note.trim())) continue
        await saveExerciseLog({ session_log_id: saved.id, session_exercise_id: e.id, exercise_id: e.exercise_id, date: today,
          value: v.value === '' ? null : Number(v.value), rpe: v.rpe, note: v.note.trim() })
      }
      onSaved()
    } catch {
      setError('No se pudo guardar la sesión')
      setBusy(false)
    }
  }

  let load: string | null = null
  if (se?.load_pct != null && se.test_exercise_id) {
    const test = latestMark(marks, se.test_exercise_id)
    const name = exercises.get(se.test_exercise_id)?.name ?? 'el test'
    load = test
      ? `Carga: ${loadFromTest(se.load_pct, test.value)} kg (${se.load_pct} % de tu ${name}: ${test.value} kg, ${shortDate(test.date)})`
      : `Haz antes «${name}» para calcular la carga`
  }

  return (
    <div className="session-run" role="dialog" aria-modal="true" aria-label={day.session.title}>
      <header>
        <button type="button" className="link" onClick={onClose}>Salir</button>
        <strong>{day.session.title}</strong>
        <span className="muted">{Math.min(i + 1, list.length)}/{list.length}</span>
      </header>
      {se && x ? (
        <section key={se.id} aria-label={x.name}>
          <h2>{x.name}</h2>
          <p className="muted">{prescriptionText(se)}</p>
          {load && <p className="load">{load}</p>}
          {se.notes && <p>{se.notes}</p>}
          <button type="button" className="link" onClick={() => setInfo(x)}>Cómo se hace</button>
          {timerSteps(se).length > 0 && <Timer steps={timerSteps(se)} sets={se.sets ?? 1} reps={se.work_s && se.rest_s ? se.reps ?? 1 : 1} />}
          {wall && (se.problem_ids.length > 0 || se.grade_min != null || se.grade_max != null) && (
            <WallProblems problems={wallProblemsFor(wall, se)} sent={sent} onSent={(p, grade) => { setSent((old) => [...old, p.id]); sentGrade(se.id, grade) }} />
          )}
          {x.measure !== 'libre' && (
            <label>Tu marca{MEASURE_UNIT[x.measure] ? ` (${MEASURE_UNIT[x.measure]})` : ''}
              <MarkInput label={MEASURE_UNIT[x.measure] ? `Tu marca (${MEASURE_UNIT[x.measure]})` : 'Tu marca'} measure={x.measure} value={entry.value} onChange={(v) => set({ value: v })} />
            </label>
          )}
          <span className="field-label">Esfuerzo (RPE)</span>
          <Rpe label="Esfuerzo del ejercicio" value={entry.rpe} onChange={(n) => set({ rpe: n })} />
          <label>Nota<input maxLength={500} value={entry.note} onChange={(e) => set({ note: e.target.value })} /></label>
        </section>
      ) : (
        <section aria-label="Terminar">
          <h2>¿Qué tal la sesión?</h2>
          <span className="field-label">Esfuerzo de la sesión (RPE)</span>
          <Rpe label="Esfuerzo de la sesión" value={rpe} onChange={setRpe} />
          <label>Comentario para tu entrenador<textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
          {error && <p role="alert" className="error">{error}</p>}
          <button type="button" disabled={busy} onClick={finish}>Terminar sesión</button>
        </section>
      )}
      <footer className="row-buttons">
        <button type="button" className="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>Anterior</button>
        {i < list.length && <button type="button" onClick={() => setI(i + 1)}>{i === list.length - 1 ? 'Terminar' : 'Siguiente'}</button>}
      </footer>
      {info && <ExerciseSheet exercise={info} onClose={() => setInfo(null)} />}
    </div>
  )
}
