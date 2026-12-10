import { useEffect, useState } from 'react'
import { deleteSessionMarks, listWallProblems, saveExerciseLog, saveSessionLog, type Exercise, type ExerciseLog, type PlanDetail, type SessionLog } from '../data/training.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { latestMark, loadFromTest, type PlannedDay, MEASURE_UNIT, prescriptionText, SESSION_SECTIONS, shortDate, sortBySection, effortText, timerSteps, wallProblemsFor, type WallProblem } from '../lib/training.ts'
import { AscentSheet } from '../problems/AscentSheet.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { MarkInput } from './MarkInput.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { Efforts, Timer } from './Timer.tsx'

type Entry = { value: string; rpe: number | null; note: string; sets: { d: string; p: string; e?: number }[] }
const EMPTY: Entry = { value: '', rpe: null, note: '', sets: [] }
const NO_SET: Entry['sets'][number] = { d: '', p: '' }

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
        sets: (m.sets_done ?? []).map((s) => ({ d: s.d == null ? '' : String(s.d), p: s.p == null ? '' : String(s.p), e: s.e })) }])))
  const [rpe, setRpe] = useState<number | null>(log?.rpe ?? null)
  const [comment, setComment] = useState(log?.comment ?? '')
  const [info, setInfo] = useState<Exercise | null>(null)
  const [finished, setFinished] = useState<string[]>([]) // ejercicios acabados: solo entonces se pregunta el esfuerzo
  const [busy, setBusy] = useState(false)
  const [more, setMore] = useState(false)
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
        const sets = v?.sets.filter((s) => s?.d || s?.e).map((s) => ({ ...(s.d ? { d: Number(s.d) } : {}), p: s.p ? Number(s.p) : null, ...(s.e ? { e: s.e } : {}) })) ?? []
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

  const [progress, setProgress] = useState<Record<string, number>>({}) // lo que lleva el temporizador de cada ejercicio
  const setEffort = (id: string, n: number, e: number) => setEntries((old) => {
    const v = old[id] ?? EMPTY
    const sets = Array.from({ length: Math.max(v.sets.length, n) }, (_, k) => v.sets[k] ?? NO_SET)
    sets[n - 1] = { ...sets[n - 1]!, e }
    return { ...old, [id]: { ...v, sets } }
  })
  const finish = (id: string) => setFinished((old) => (old.includes(id) ? old : [...old, id]))
  const goTo = (k: number) => { setI(k); setMore(false); setInfo(null) }

  let load: string | null = null
  let kilos: string | null = se?.load_kg != null ? `${se.load_kg} kg` : null
  if (se?.load_pct != null && se.test_exercise_id) {
    const test = latestMark(marks, se.test_exercise_id)
    const name = exercises.get(se.test_exercise_id)?.name ?? 'el test'
    if (test) kilos = `${loadFromTest(se.load_pct, test.value)} kg`
    load = test
      ? `Carga: ${kilos} (${se.load_pct} % de tu ${name}: ${test.value} kg, ${shortDate(test.date)})`
      : `Haz antes «${name}» para calcular la carga`
  }
  const nextExercise = list[i + 1]
  const nextName = nextExercise && exercises.get(nextExercise.exercise_id)?.name
  const facts: [string, string][] = se ? [
    ...(kilos ? [[kilos, 'peso'] as [string, string]] : []),
    ...(se.work_s ? [[`${se.work_s} s`, 'trabajo'] as [string, string]] : se.reps ? [[String(se.reps), 'repeticiones'] as [string, string]] : []),
  ] : []
  const howto = se && (
    <>
      {se.section && se.section !== 'principal' && <b>{`${SESSION_SECTIONS[se.section as keyof typeof SESSION_SECTIONS] ?? se.section}. `}</b>}
      {se.notes || x?.description?.split('. ')[0]}
      {load && <span className="load">{load}</span>}
      {se.ce_max && <span className="load">CE: haces lo indicado con margen hasta {se.ce_max}. Solemos quedarnos cortos al estimar cuánto podemos hacer: ajusta con prudencia.</span>}
    </>
  )
  const after = nextExercise && <small>{`Luego: ${nextName ?? 'Ejercicio'} · ${prescriptionText(nextExercise)}`}</small>
  const over = Boolean(se && finished.includes(se.id))
  const bySet = effortText(entry.sets.map((s) => ({ p: null, e: s?.e })))
  const touched = Object.keys(entries).length > 0 || finished.length > 0 || i > 0
  const exit = () => (touched ? save(false) : onClose())
  const timed = se ? timerSteps(se) : []

  return (
    <div className="session-run" role="dialog" aria-modal="true" aria-label={day.session.title}>
      <header>
        <button type="button" className="round" aria-label="Guardar y salir" disabled={busy} onClick={exit}>✕</button>
        <span><strong>{x?.name ?? day.session.title}</strong><small>{se ? `Ejercicio ${i + 1} de ${list.length}${kilos ? ` · ${kilos}` : ''}` : day.session.title}</small></span>
        {x ? <button type="button" className="round" aria-label="Cómo se hace" onClick={() => setInfo(x)}>i</button> : <span />}
        <div className="run-bar" aria-hidden="true">
          {list.map((e, k) => <i key={e.id}><b style={{ width: `${(k < i ? 1 : k === i ? (finished.includes(e.id) ? 1 : progress[e.id] ?? 0) : 0) * 100}%` }} /></i>)}
        </div>
      </header>
      {error && <p role="alert" className="error">{error}</p>}
      {se && x ? (
        <section key={se.id} aria-label={x.name}>
          {timed.length > 0 ? (
            <Timer steps={timed} sets={se.sets ?? 1} reps={se.work_s && se.rest_s ? se.reps ?? 1 : 1} verb={x.category === 'dedos' ? 'Cuelga' : 'Trabaja'}
              facts={facts} after={after} howto={howto} onDone={() => finish(se.id)}
              onSetEffort={(n, e) => setEffort(se.id, n, e)} onProgress={(f) => setProgress((old) => ({ ...old, [se.id]: f }))} />
          ) : (
            <div className="pl ready">
              <p className="shout">Tu turno</p>
              <div className="mid"><p className="digits text">{prescriptionText(se) || 'A tu ritmo'}</p></div>
              <div className="after"><b>{nextName ? `Después: ${nextName}` : 'Es lo último'}</b></div>
              <div className="ctrl">
                <p className="howto">{howto}</p>
                <button type="button" className="go" onClick={() => finish(se.id)}>✓ Hecho</button>
              </div>
            </div>
          )}
          {over && (
            <Sheet title={`${x.name}, hecho`} onClose={() => setFinished((old) => old.filter((id) => id !== se.id))}>
              {bySet && <p className="muted">{`Por serie: ${bySet}`}</p>}
              {wall && (se.problem_ids.length > 0 || se.grade_min != null || se.grade_max != null) && (
                <WallProblems problems={wallProblemsFor(wall, se)} sent={sent} onSent={(p, grade) => { setSent((old) => [...old, p.id]); sentGrade(se.id, grade) }} />
              )}
              <p className="muted">¿Qué tal ha ido?</p>
              <Efforts label="Qué tal ha ido el ejercicio" value={entry.rpe} onPick={(n) => set({ rpe: n })} />
              <button type="button" className="link" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Ocultar detalles' : 'Apuntar más detalles'}</button>
              {more && (
                <div className="sheet-form">
                  <span className="field-label">Esfuerzo exacto, del 1 al 10</span>
                  <Rpe label="Esfuerzo del ejercicio" value={entry.rpe} onChange={(n) => set({ rpe: n })} />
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
                  <label>Nota<input maxLength={500} value={entry.note} onChange={(e) => set({ note: e.target.value })} /></label>
                </div>
              )}
              <button type="button" className="big-button" disabled={entry.rpe == null} onClick={() => goTo(i + 1)}>
                {entry.rpe == null ? 'Elige qué tal ha ido' : nextExercise ? 'Siguiente ejercicio' : 'Terminar'}
              </button>
            </Sheet>
          )}
        </section>
      ) : (
        <section aria-label="Terminar" className="run-finish">
          <span className="run-check" aria-hidden="true">✓</span>
          <h2>Sesión terminada</h2>
          <p className="muted">{`${list.length} ${list.length === 1 ? 'ejercicio' : 'ejercicios'}. Buen trabajo.`}</p>
          <Efforts label="Esfuerzo de la sesión" value={rpe} onPick={setRpe} />
          <textarea rows={2} maxLength={1000} aria-label="Comentario" placeholder="¿Algo que contarle a tu entrenador?" value={comment} onChange={(e) => setComment(e.target.value)} />
          <button type="button" className="big-button" disabled={busy} onClick={() => save(true)}>Guardar</button>
          <button type="button" className="link" onClick={() => goTo(list.length - 1)}>Volver al último ejercicio</button>
        </section>
      )}
      {info && se && (
        <ExerciseSheet exercise={info} onClose={() => setInfo(null)}>
          <div className="row-buttons">
            {i > 0 && <button type="button" className="secondary" onClick={() => goTo(i - 1)}>Ejercicio anterior</button>}
            <button type="button" className="secondary" onClick={() => { setInfo(null); finish(se.id) }}>Dar por terminado</button>
          </div>
        </ExerciseSheet>
      )}
    </div>
  )
}
