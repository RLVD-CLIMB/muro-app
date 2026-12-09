import { useEffect, useState } from 'react'
import { deleteSessionMarks, listWallProblems, saveExerciseLog, saveSessionLog, type Exercise, type ExerciseLog, type PlanDetail, type SessionLog } from '../data/training.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { latestMark, loadFromTest, type PlannedDay, MEASURE_UNIT, prescriptionText, SESSION_SECTIONS, shortDate, sortBySection, timerSteps, wallProblemsFor, type WallProblem } from '../lib/training.ts'
import { AscentSheet } from '../problems/AscentSheet.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { MarkInput } from './MarkInput.tsx'
import { Timer } from './Timer.tsx'

type Entry = { value: string; rpe: number | null; note: string; sets: { d: string; p: string }[] }
const EMPTY: Entry = { value: '', rpe: null, note: '', sets: [] }
const NO_SET = { d: '', p: '' }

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
  const [logging, setLogging] = useState<WallProblem | null>(null)
  const [all, setAll] = useState(false)
  const FEW = 6
  if (problems.length === 0) return <p className="muted">No hay bloques de ese grado en la pared activa.</p>
  return (
    <section className="wall-problems" aria-label="Bloques del muro">
      <h3>Bloques del muro</h3>
      <ul className="plain-list">
        {(all ? problems : problems.slice(0, FEW)).map((p) => (
          <li key={p.id}>
            <span><strong>{p.name}</strong> <span className="muted">{FONT_GRADES[p.grade]}</span></span>
            {sent.includes(p.id) ? <span className="muted">Encadenado ✓</span>
              : <button type="button" className="secondary" onClick={() => setLogging(p)}>Encadenado</button>}
          </li>
        ))}
      </ul>
      {!all && problems.length > FEW && <button type="button" className="link" onClick={() => setAll(true)}>Ver los {problems.length}</button>}
      <p className="muted">Se apunta como una ascensión normal: sale en el bloque y en la comunidad.</p>
      {logging && <AscentSheet problemId={logging.id} grade={logging.grade} onClose={() => setLogging(null)}
        onSaved={(grade) => { onSent(logging, grade); setLogging(null) }} />}
    </section>
  )
}

/** Hacer la sesión: ejercicio a ejercicio con su temporizador, y al final apuntar marcas, esfuerzo y comentario. */
export function SessionRun({ day, detail, exercises, marks, log, today, onClose, onSaved }: {
  day: PlannedDay; detail: PlanDetail; exercises: Map<string, Exercise>; marks: ExerciseLog[]; log?: SessionLog; today: string
  onClose: () => void; onSaved: () => void
}) {
  const list = sortBySection(detail.exercises.filter((e) => e.session_id === day.session.id))
  const [i, setI] = useState(0)
  // Si la sesión quedó a medias, se retoma con lo ya apuntado
  const [entries, setEntries] = useState<Record<string, Entry>>(() => Object.fromEntries(
    marks.filter((m) => log && m.session_log_id === log.id && m.session_exercise_id)
      .map((m) => [m.session_exercise_id!, { value: m.value == null ? '' : String(m.value), rpe: m.rpe, note: m.note,
        sets: (m.sets_done ?? []).map((s) => ({ d: String(s.d), p: s.p == null ? '' : String(s.p) })) }])))
  const [rpe, setRpe] = useState<number | null>(log?.rpe ?? null)
  const [comment, setComment] = useState(log?.comment ?? '')
  const [info, setInfo] = useState<Exercise | null>(null)
  const [finished, setFinished] = useState<string[]>([]) // ejercicios acabados: solo entonces se pregunta el esfuerzo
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

  async function save(done: boolean) {
    setBusy(true)
    setError(null)
    try {
      const saved = await saveSessionLog({
        plan_id: detail.plan.id, plan_session_id: day.session.id, week: day.planWeek, scheduled_date: day.scheduledDate,
        date: today, done, partial: !done, rpe, comment: comment.trim(),
      }, savedId)
      setSavedId(saved.id)
      await deleteSessionMarks(saved.id)
      for (const e of list) {
        const v = entries[e.id]
        const sets = v?.sets.filter((s) => s?.d).map((s) => ({ d: Number(s.d), p: s.p ? Number(s.p) : null })) ?? []
        if (!v || (v.value === '' && v.rpe == null && !v.note.trim() && sets.length === 0)) continue
        await saveExerciseLog({ session_log_id: saved.id, session_exercise_id: e.id, exercise_id: e.exercise_id, date: today,
          value: v.value === '' ? null : Number(v.value), rpe: v.rpe, note: v.note.trim(), sets_done: sets })
      }
      onSaved()
    } catch {
      setError('No se pudo guardar la sesión')
      setBusy(false)
    }
  }

  // Con carácter de esfuerzo, se apunta serie a serie
  const setRows = se?.ce_max ? Math.max(se.sets_max ?? se.sets ?? 1, entry.sets.length) : 0
  const unit = se?.work_s ? 's' : 'reps'
  const setCe = (n: number, patch: Partial<typeof NO_SET>) => set({ sets: Array.from({ length: setRows }, (_, k) => ({ ...(entry.sets[k] ?? NO_SET), ...(k === n ? patch : {}) })) })

  const askRpe = se && (timerSteps(se).length === 0 || finished.includes(se.id) || entry.rpe != null)
  const finish = (id: string) => setFinished((old) => [...old, id])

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
        <button type="button" className="link" disabled={busy} onClick={() => save(false)}>Guardar y salir</button>
        <strong>{day.session.title}</strong>
        <span className="muted">{Math.min(i + 1, list.length)}/{list.length}</span>
      </header>
      {se && x ? (
        <section key={se.id} aria-label={x.name}>
          {se.section && se.section !== 'principal' && <p className="muted section-title">{SESSION_SECTIONS[se.section as keyof typeof SESSION_SECTIONS] ?? se.section}</p>}
          <h2>{x.name}</h2>
          <p className="muted">{prescriptionText(se)}</p>
          {se.ce_max && <p className="muted">CE: haces lo indicado con margen hasta {se.ce_max}. Solemos quedarnos cortos al estimar cuánto podemos hacer: ajusta con prudencia.</p>}
          {load && <p className="load">{load}</p>}
          {se.notes && <p>{se.notes}</p>}
          <button type="button" className="link" onClick={() => setInfo(x)}>Cómo se hace</button>
          {timerSteps(se).length > 0 && <Timer steps={timerSteps(se)} sets={se.sets ?? 1} reps={se.work_s && se.rest_s ? se.reps ?? 1 : 1} onDone={() => finish(se.id)} />}
          {wall && (se.problem_ids.length > 0 || se.grade_min != null || se.grade_max != null) && (
            <WallProblems problems={wallProblemsFor(wall, se)} sent={sent} onSent={(p, grade) => { setSent((old) => [...old, p.id]); sentGrade(se.id, grade) }} />
          )}
          {setRows > 0 && (
            <fieldset className="ce-sets">
              <legend>Esfuerzo por serie ({unit}): hechas y cuántas podrías</legend>
              {Array.from({ length: setRows }, (_, n) => (
                <div key={n} className="ce-set">
                  <span className="muted">Serie {n + 1}</span>
                  <input type="number" inputMode="numeric" min={0} max={3600} aria-label={`Serie ${n + 1}: hechas`} placeholder={String(se.work_s ?? se.reps ?? '')}
                    value={entry.sets[n]?.d ?? ''} onChange={(e) => setCe(n, { d: e.target.value })} />
                  <span>de</span>
                  <input type="number" inputMode="numeric" min={0} max={3600} aria-label={`Serie ${n + 1}: posibles`} placeholder={String(se.ce_max)}
                    value={entry.sets[n]?.p ?? ''} onChange={(e) => setCe(n, { p: e.target.value })} />
                </div>
              ))}
            </fieldset>
          )}
          {x.measure !== 'libre' && (
            <label>Tu marca{MEASURE_UNIT[x.measure] ? ` (${MEASURE_UNIT[x.measure]})` : ''}
              <MarkInput label={MEASURE_UNIT[x.measure] ? `Tu marca (${MEASURE_UNIT[x.measure]})` : 'Tu marca'} measure={x.measure} value={entry.value} onChange={(v) => set({ value: v })} />
            </label>
          )}
          {askRpe ? (
            <>
              <span className="field-label">Esfuerzo del ejercicio (RPE)</span>
              <Rpe label="Esfuerzo del ejercicio" value={entry.rpe} onChange={(n) => set({ rpe: n })} />
            </>
          ) : <button type="button" className="link" onClick={() => finish(se.id)}>He terminado el ejercicio</button>}
          <label>Nota<input maxLength={500} value={entry.note} onChange={(e) => set({ note: e.target.value })} /></label>
        </section>
      ) : (
        <section aria-label="Terminar">
          <h2>¿Qué tal la sesión?</h2>
          <span className="field-label">Esfuerzo de la sesión (RPE)</span>
          <Rpe label="Esfuerzo de la sesión" value={rpe} onChange={setRpe} />
          <label>Comentario para tu entrenador<textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
          {error && <p role="alert" className="error">{error}</p>}
          <button type="button" disabled={busy} onClick={() => save(true)}>Terminar sesión</button>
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
