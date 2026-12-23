import { useEffect, useState } from 'react'
import { getAthlete, listWallProblems, type Athlete, type Exercise, type ExerciseLog, type PlanDetail, type SessionLog } from '../data/training.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { swapFor, type Opinion } from '../lib/onboarding.ts'
import { suggestLoad } from '../lib/progression.ts'
import { gradeRange, latestMark, loadFromTest, type PlannedDay, MEASURE_UNIT, prescriptionText, SESSION_SECTIONS, shortDate, sortBySection, effortText, timerSteps, wallProblemsFor, type WallProblem } from '../lib/training.ts'
import { AscentSheet } from '../problems/AscentSheet.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { MarkInput } from './MarkInput.tsx'
import { pendingSessions } from './pendingSessions.ts'
import { EdgeSelect } from './EdgeSelect.tsx'
import { isHang } from '../lib/marks.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { setTrainingSound, useTrainingSound } from '../lib/sound.ts'
import { Efforts, ExerciseCard, Timer } from './Timer.tsx'

type Entry = { value: string; edge?: string; rpe: number | null; note: string; sets: { d: string; p: string; e?: number }[] }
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
      {logging && <AscentSheet problemId={logging.id} name={logging.name} grade={logging.grade} back="Volver a la sesión" onClose={() => setLogging(null)}
        onSaved={(grade) => onSent(logging, grade)} />}
    </section>
  )
}

/** Lo que se lleva hecho, guardado en el móvil por si se cierra la app a mitad: al volver se retoma donde se dejó. */
type Draft = { at: number; i: number; entries: Record<string, Entry>; rpe: number | null; comment: string; finished: string[]; sent: string[] }
const DRAFT_DAYS = 7
const draftKey = (day: PlannedDay) => `spraywall-sesion:${day.session.id}:${day.planWeek}`
function loadDraft(key: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? 'null') as Draft | null
    return d && Date.now() - d.at < DRAFT_DAYS * 86_400_000 ? d : null
  } catch { return null }
}
const saveDraft = (key: string, d: Draft) => { try { localStorage.setItem(key, JSON.stringify(d)) } catch { /* sin almacenamiento, no hay borrador */ } }
const clearDraft = (key: string) => { try { localStorage.removeItem(key) } catch { /* nada que borrar */ } }

/** Hacer la sesión: ejercicio a ejercicio con su temporizador, y al final apuntar marcas, esfuerzo y comentario. */
/** Altavoz de trazo redondeado, como la ✕ que tiene al lado. */
function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {on ? <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
    </svg>
  )
}

export function SessionRun({ day, detail, exercises, marks, log, today, onClose, onSaved }: {
  day: PlannedDay; detail: PlanDetail; exercises: Map<string, Exercise>; marks: ExerciseLog[]; log?: SessionLog; today: string
  onClose: () => void; onSaved: () => void
}) {
  const sound = useTrainingSound()
  const list = sortBySection(detail.exercises.filter((e) => e.session_id === day.session.id))
  const key = draftKey(day)
  const [draft] = useState(() => loadDraft(key))
  const [i, setI] = useState(() => Math.min(draft?.i ?? 0, Math.max(0, list.length - 1)))
  // Si la sesión quedó a medias, se retoma con lo ya apuntado (y el borrador, que es más reciente, manda)
  const saved = () => Object.fromEntries(
    marks.filter((m) => log && m.session_log_id === log.id && m.session_exercise_id)
      .map((m) => [m.session_exercise_id!, { value: m.value == null ? '' : String(m.value), edge: m.edge_mm == null ? undefined : String(m.edge_mm), rpe: m.rpe, note: m.note,
        sets: (m.sets_done ?? []).map((s) => ({ d: s.d == null ? '' : String(s.d), p: s.p == null ? '' : String(s.p), e: s.e })) }]))
  const [initial] = useState<Record<string, Entry>>(saved)
  const [entries, setEntries] = useState<Record<string, Entry>>(draft?.entries ?? initial)
  const [rpe, setRpe] = useState<number | null>(draft ? draft.rpe : log?.rpe ?? null)
  const [comment, setComment] = useState(draft ? draft.comment : log?.comment ?? '')
  const [info, setInfo] = useState<Exercise | null>(null)
  const [onWall, setOnWall] = useState(false) // la lista de bloques del muro, abierta a mitad del ejercicio
  const [finished, setFinished] = useState<string[]>(draft?.finished ?? []) // ejercicios acabados: solo entonces se pregunta el esfuerzo
  const [busy, setBusy] = useState(false)
  const [more, setMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wall, setWall] = useState<WallProblem[]>()
  const [sent, setSent] = useState<string[]>(draft?.sent ?? []) // encadenados en esta sesión, para no apuntarlos dos veces
  const needsWall = list.some((e) => e.problem_ids.length > 0 || e.grade_min != null || e.grade_max != null)
  useEffect(() => {
    if (!needsWall) return
    let alive = true
    listWallProblems().then((w) => { if (alive) setWall(w) }).catch(() => { if (alive) setWall([]) })
    return () => { alive = false }
  }, [needsWall])
  // Solo en el plan que preparó la app se le puede decir qué no va bien
  const [athlete, setAthlete] = useState<Athlete | null>(null)
  const [said, setSaid] = useState<Record<string, Opinion>>({}) // por ejercicio de la sesión
  const own = detail.plan.owner_id === detail.plan.client_id
  useEffect(() => {
    if (!own) return
    let alive = true
    getAthlete().then((a) => { if (alive && a?.planId === detail.plan.id) setAthlete(a) }).catch(() => {})
    return () => { alive = false }
  }, [own, detail.plan.id])
  const se = list[i]
  const x = se && exercises.get(se.exercise_id)
  const entry = (se && entries[se.id]) ?? EMPTY
  const set = (patch: Partial<Entry>) => se && setEntries({ ...entries, [se.id]: { ...entry, ...patch } })
  // Lo encadenado sube la marca del ejercicio si es su mejor grado
  const sentGrade = (id: string, grade: number) => setEntries((old) => {
    const e = old[id] ?? EMPTY
    return { ...old, [id]: { ...e, value: e.value !== '' && Number(e.value) >= grade ? e.value : String(grade) } }
  })

  const hang = (e: { exercise_id: string }) => isHang(exercises.get(e.exercise_id))

  const missingEdge = () => list.find((e) => hang(e) && entries[e.id]?.value && !(entries[e.id]!.edge ?? lastEdge(e)))

  async function save(done: boolean, date = today) {
    const noEdge = missingEdge()
    if (noEdge) { setError(`Elige el canto en «${exercises.get(noEdge.exercise_id)!.name}»`); return }
    setBusy(true)
    setError(null)
    try {
      const marks = list.flatMap((e) => {
        const v = entries[e.id]
        const sets = v?.sets.filter((s) => s?.d || s?.e).map((s) => ({ ...(s.d ? { d: Number(s.d) } : {}), p: s.p ? Number(s.p) : null, ...(s.e ? { e: s.e } : {}) })) ?? []
        if (!v || (v.value === '' && v.rpe == null && !v.note.trim() && sets.length === 0)) return []
        return [{ id: crypto.randomUUID(), session_exercise_id: e.id, exercise_id: e.exercise_id, date,
          value: v.value === '' ? null : Number(v.value), ...(hang(e) && (v.edge ?? lastEdge(e)) ? { edge_mm: Number(v.edge ?? lastEdge(e)) } : {}), rpe: v.rpe, note: v.note.trim(), sets_done: sets }]
      })
      const opinions = list.flatMap((e) => (said[e.id] ? [{ exerciseId: e.exercise_id, name: exercises.get(e.exercise_id)!.name, opinion: said[e.id]! }] : []))
      // Sin cobertura se queda en el móvil y se envía sola al volver la red
      await pendingSessions.send({
        log: {
          plan_id: detail.plan.id, plan_session_id: day.session.id, week: day.planWeek, scheduled_date: day.scheduledDate,
          date, done, partial: !done, rpe, comment: comment.trim(),
        },
        marks, ...(athlete && opinions.length ? { said: opinions } : {}),
      })
      if (done) clearDraft(key)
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
  const goTo = (k: number) => { setI(k); setMore(false); setInfo(null); setOnWall(false) }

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
  // En el plan propio la app aprende de la última vez; en el de un entrenador manda el entrenador
  const tip = own && se && x && !x.is_test && se.load_pct == null && (!se.section || se.section === 'principal')
    ? suggestLoad(marks.filter((m) => !log || m.session_log_id !== log.id), x, Boolean(se.work_s)) : null
  if (tip?.kg != null) kilos = `${tip.kg} kg`
  // El canto en que se cuelga el test: por defecto el de la última vez
  const lastEdge = (e: { exercise_id: string }) => marks.filter((m) => m.exercise_id === e.exercise_id && m.edge_mm != null).sort((p, q) => q.date.localeCompare(p.date))[0]?.edge_mm?.toString()
  const edgeField = se && x && hang(se) && (
    <EdgeSelect value={entry.edge ?? lastEdge(se) ?? ''} onChange={(v) => set({ edge: v })} />
  )
  const markField = x && x.measure !== 'libre' && (
    <label>Tu marca{MEASURE_UNIT[x.measure] ? ` (${MEASURE_UNIT[x.measure]})` : ''}
      <MarkInput label={MEASURE_UNIT[x.measure] ? `Tu marca (${MEASURE_UNIT[x.measure]})` : 'Tu marca'} measure={x.measure} value={entry.value} onChange={(v) => set({ value: v })} />
    </label>
  )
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
      {tip && <span className="load">{tip.text}</span>}
      {se.ce_max && <span className="load">CE: haces lo indicado con margen hasta {se.ce_max}. Solemos quedarnos cortos al estimar cuánto podemos hacer: ajusta con prudencia.</span>}
    </>
  )
  const over = Boolean(se && finished.includes(se.id))
  const wallList = se && wall && (se.problem_ids.length > 0 || gradeRange(se)) && (
    <WallProblems problems={wallProblemsFor(wall, se)} sent={sent} onSent={(p, grade) => { setSent((old) => [...old, p.id]); sentGrade(se.id, grade) }} />
  )
  const wallButton = wallList && (
    <button type="button" className="ex-wall" onClick={() => setOnWall(true)}>{se.problem_ids.length ? 'Ver tus bloques' : `Ver bloques de ${gradeRange(se)}`}</button>
  )
  const bySet = effortText(entry.sets.map((s) => ({ p: null, e: s?.e })))
  const touched = entries !== initial || finished.length > 0 || i > 0
  useEffect(() => { if (touched) saveDraft(key, { at: Date.now(), i, entries, rpe, comment, finished, sent }) }, [touched, key, i, entries, rpe, comment, finished, sent])
  // Salir de una repetición no desmarca la sesión que ya estaba hecha, ni le cambia el día
  // Se cierra al momento: el borrador ya está en el móvil y el guardado sigue por detrás (si falla, se retoma desde el borrador)
  const exit = () => {
    if (!touched) return onClose()
    const noEdge = missingEdge()
    if (noEdge) return setError(`Elige el canto en «${exercises.get(noEdge.exercise_id)!.name}»`)
    void (log?.done ? save(true, log.date) : save(false))
    onClose()
  }
  const timed = se ? timerSteps(se, !x?.is_test) : []
  // «Atrás» (gesto, botón o Escape) no saca de la sesión sin preguntar; con una hoja encima, la cierra a ella
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    const back = () => { if (document.querySelector('.sheet')) return; if (touched) setAsking(true); else onClose() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') back() }
    window.addEventListener('keydown', onKey)
    const Ctor = (window as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy: () => void } }).CloseWatcher
    const w = Ctor && !asking ? new Ctor() : null
    if (w) w.onclose = back
    return () => { window.removeEventListener('keydown', onKey); w?.destroy() }
  }, [touched, asking, onClose])

  return (
    <div className="session-run" role="dialog" aria-modal="true" aria-label={day.session.title}>
      <header>
        <button type="button" className="round" aria-label="Guardar y salir" disabled={busy} onClick={exit}>✕</button>
        <span><small>{se ? `Ejercicio ${i + 1} de ${list.length} · ${nextName ? `Luego: ${nextName}` : 'Es lo último'}` : day.session.title}</small></span>
        <button type="button" className="round sound-btn" aria-pressed={sound} aria-label={sound ? 'Silenciar el sonido del entreno' : 'Activar el sonido del entreno'} onClick={() => setTrainingSound(!sound)}><SpeakerIcon on={sound} /></button>
        <div className="run-bar" aria-hidden="true">
          {list.map((e, k) => <i key={e.id}><b style={{ width: `${(k < i ? 1 : k === i ? (finished.includes(e.id) ? 1 : progress[e.id] ?? 0) : 0) * 100}%` }} /></i>)}
        </div>
      </header>
      {draft && i === draft.i && entries === draft.entries && <p className="muted">Retomas la sesión donde la dejaste.</p>}
      {asking && (
        <Sheet title="¿Salir de la sesión?" onClose={() => setAsking(false)}>
          <p className="muted">Lo que llevas apuntado se guarda y puedes retomarla cuando quieras.</p>
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={exit}>Guardar y salir</button>
            <button type="button" className="link" onClick={() => setAsking(false)}>Seguir entrenando</button>
          </div>
        </Sheet>
      )}
      {error && (
        <p role="alert" className="error">{error} <button type="button" className="link" onClick={onClose}>Salir sin guardar</button></p>
      )}
      {se && x ? (
        <section key={se.id} aria-label={x.name}>
          {timed.length > 0 ? (
            <Timer steps={timed} sets={se.sets ?? 1} reps={se.work_s && se.rest_s ? se.reps ?? 1 : 1} verb={x.category === 'dedos' ? 'Cuelga' : 'Trabaja'}
              name={x.name} onInfo={() => setInfo(x)} wall={wallButton} facts={facts} howto={howto} onDone={() => finish(se.id)}
              onSetEffort={(n, e) => setEffort(se.id, n, e)} onProgress={(f) => setProgress((old) => ({ ...old, [se.id]: f }))} />
          ) : (
            <div className="pl ready">
              <p className="shout">Tu turno</p>
              <div className="mid"><ExerciseCard name={x.name} facts={prescriptionText(se) || 'A tu ritmo'} onInfo={() => setInfo(x)}>{wallButton}</ExerciseCard></div>
              <div className="ctrl">
                <p className="howto">{howto}</p>
                <button type="button" className="go" onClick={() => finish(se.id)}>✓ Hecho</button>
              </div>
            </div>
          )}
          {onWall && !over && <Sheet title={x.name} x onClose={() => setOnWall(false)}>{wallList}</Sheet>}
          {over && (
            <Sheet title={`${x.name}, hecho`} onClose={() => setFinished((old) => old.filter((id) => id !== se.id))}>
              {bySet && <p className="muted">{`Por serie: ${bySet}`}</p>}
              {wallList}
              <p className="muted">¿Qué tal ha ido?</p>
              <Efforts label="Qué tal ha ido el ejercicio" value={entry.rpe} onPick={(n) => set({ rpe: n })} />
              {/* El peso va a la vista: es lo que enseña a la app cuánto ponerte la próxima vez */}
              {x.measure === 'kg' && <div className="sheet-form">{edgeField}{markField}</div>}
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
                  {x.measure !== 'kg' && <>{edgeField}{markField}</>}
                  <label>Nota<input maxLength={500} value={entry.note} onChange={(e) => set({ note: e.target.value })} /></label>
                </div>
              )}
              {athlete && !x.is_test && (!se.section || se.section === 'principal') && (
                <>
                  <div className="chips" role="group" aria-label="Algo no va con este ejercicio">
                    {([['molesta', 'Me molesta'], ...(swapFor(x.name, athlete.answers) ? [['gusta', 'No me gusta']] : [])] as [Opinion, string][]).map(([key, text]) => (
                      <button key={key} type="button" aria-pressed={said[se.id] === key}
                        onClick={() => setSaid(({ [se.id]: old, ...rest }) => (old === key ? rest : { ...rest, [se.id]: key }))}>{text}</button>
                    ))}
                  </div>
                  {said[se.id] === 'molesta' && <p className="muted">Lo quito de tu plan. Si sigue molestando, ve a un fisio.</p>}
                  {said[se.id] === 'gusta' && <p className="muted">{`La próxima vez harás «${swapFor(x.name, athlete.answers)!.name}».`}</p>}
                </>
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
          <textarea rows={2} maxLength={1000} aria-label="Comentario" placeholder="¿Algo que contarle a tu entrenador? (opcional)" value={comment} onChange={(e) => setComment(e.target.value)} />
          <button type="button" className="big-button" disabled={busy || rpe == null} onClick={() => save(true)}>Guardar</button>
          {rpe == null && <p className="muted">Elige cómo ha ido para guardar</p>}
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
