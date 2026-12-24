import { useEffect, useState } from 'react'
import { getAthlete, listWallProblems, type Athlete, type Exercise, type ExerciseLog, type PlanDetail, type SessionLog } from '../data/training.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { swapFor, type Opinion } from '../lib/onboarding.ts'
import { suggestLoad } from '../lib/progression.ts'
import { amount, askedFor, kilosFor, kilosText, loadFor, sessionEffort, sessionWins, weekCount } from '../lib/session.ts'
import { gradeRange, latestMark, type PlannedDay, MEASURE_UNIT, prescriptionText, SESSION_SECTIONS, shortDate, exercisesOf, timerSteps, wallProblemsFor, type WallProblem } from '../lib/training.ts'
import { AscentSheet } from '../problems/AscentSheet.tsx'
import { LiveFigure } from './anim/ExerciseAnim.tsx'
import { Miniature } from './anim/Miniature.tsx'
import { SendVideo } from './chat/SendVideo.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { MarkInput } from './MarkInput.tsx'
import { pendingSessions } from './pendingSessions.ts'
import { EdgeSelect } from './EdgeSelect.tsx'
import { isHang } from '../lib/marks.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { setTrainingSound, useTrainingSound } from '../lib/sound.ts'
import { Efforts, Timer, type Ended } from './Timer.tsx'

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

const OK = <svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" /></svg>

/** Los kilos de un ejercicio, con − y + o escritos. `from`: desde dónde se cuenta si está vacío. */
function Kilos({ label, value, step, from, onChange }: { label: string; value: string; step: number; from: number; onChange: (v: string) => void }) {
  const add = (d: number) => onChange(String(Math.round(((value === '' ? from : Number(value)) + d) * 10) / 10))
  return (
    <div className="done-row">
      <strong>Kilos</strong>
      <span className="done-step">
        <button type="button" aria-label="Menos kilos" onClick={() => add(-step)}>−</button>
        <label className="kg"><input aria-label={label} type="number" inputMode="decimal" step="any" min={-999} max={999} placeholder="–" value={value}
          style={{ width: `${Math.max(1, value.replace('.', '').length) + (value.includes('.') ? 0.45 : 0.1)}ch` }} onChange={(e) => onChange(e.target.value)} />kg</label>
        <button type="button" aria-label="Más kilos" onClick={() => add(step)}>+</button>
      </span>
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

/** Altavoz de trazo redondeado, como la ✕ que tiene al lado. */
function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {on ? <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
    </svg>
  )
}

/** Hacer la sesión: ejercicio a ejercicio con su reloj y, al acabar, lo que has mejorado, cómo ha ido entera y si algo molesta. */
export function SessionRun({ day, days, detail, exercises, marks, log, today, onClose, onSaved }: {
  day: PlannedDay; /** Todas sus sesiones, para decir cuántas lleva esta semana */ days: PlannedDay[]
  detail: PlanDetail; exercises: Map<string, Exercise>; marks: ExerciseLog[]; log?: SessionLog; today: string
  onClose: () => void; onSaved: () => void
}) {
  const sound = useTrainingSound()
  const list = exercisesOf(detail.exercises, day)
  const key = draftKey(day)
  const [draft] = useState(() => loadDraft(key))
  const [i, setI] = useState(() => Math.min(draft?.i ?? 0, list.length))
  // Si la sesión quedó a medias, se retoma con lo ya apuntado (y el borrador, que es más reciente, manda)
  const saved = () => Object.fromEntries(
    marks.filter((m) => log && m.session_log_id === log.id && m.session_exercise_id)
      .map((m) => [m.session_exercise_id!, { value: m.value == null ? '' : String(m.value), edge: m.edge_mm == null ? undefined : String(m.edge_mm), rpe: m.rpe, note: m.note,
        sets: (m.sets_done ?? []).map((s) => ({ d: s.d == null ? '' : String(s.d), p: s.p == null ? '' : String(s.p), e: s.e })) }]))
  const [initial] = useState<Record<string, Entry>>(saved)
  const [entries, setEntries] = useState<Record<string, Entry>>(draft?.entries ?? initial)
  const [rpe, setRpe] = useState<number | null>(draft?.rpe ?? null)
  const [comment, setComment] = useState(draft ? draft.comment : log?.comment ?? '')
  const [info, setInfo] = useState<Exercise | null>(null)
  const [onWall, setOnWall] = useState(false) // la lista de bloques del muro
  const [finished, setFinished] = useState<string[]>(draft?.finished ?? []) // ejercicios acabados: solo entonces se pregunta el esfuerzo
  const [round, setRound] = useState(0) // sube al dar por terminado o repetir un ejercicio, para que el reloj empiece de nuevo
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

  /** Lo apuntado otros días: con lo que se compara y de donde salen los kilos. */
  const before = marks.filter((m) => !log || m.session_log_id !== log.id)
  type Planned = (typeof list)[number]
  const hang = (e: Planned) => isHang(exercises.get(e.exercise_id))
  // El canto en que se cuelga el test: por defecto el de la última vez
  const lastEdge = (e: Planned) => marks.filter((m) => m.exercise_id === e.exercise_id && m.edge_mm != null).sort((p, q) => q.date.localeCompare(p.date))[0]?.edge_mm?.toString()
  const edgeOf = (e: Planned) => (hang(e) ? entries[e.id]?.edge ?? lastEdge(e) : undefined)
  const missingEdge = (some = list) => some.find((e) => hang(e) && entries[e.id]?.value && !edgeOf(e))
  const askEdge = (e: Planned) => setError(`Elige el canto en «${exercises.get(e.exercise_id)!.name}»`)
  // En el plan propio la app aprende de la última vez; en el de un entrenador manda el entrenador
  const tipFor = (e: Planned) => {
    const it = exercises.get(e.exercise_id)
    // Si el plan ya sube el peso cada semana, manda el plan
    const rises = detail.exercises.some((x) => x.id === e.id && x.load_step)
    return own && it && !it.is_test && !rises && e.load_pct == null && (!e.section || e.section === 'principal') ? suggestLoad(before, it, Boolean(e.work_s)) : null
  }
  const facts = (e: Planned) => askedFor(e, loadFor(e, before, tipFor(e)?.kg)) || prescriptionText(e) || 'A tu ritmo'

  async function save(done: boolean, date = today, effort = rpe ?? log?.rpe ?? null) {
    const noEdge = missingEdge()
    if (noEdge) return askEdge(noEdge)
    setBusy(true)
    setError(null)
    try {
      const marks = list.flatMap((e) => {
        const v = entries[e.id], edge = edgeOf(e)
        const sets = v?.sets.filter((s) => s?.d || s?.e).map((s) => ({ ...(s.d ? { d: Number(s.d) } : {}), p: s.p ? Number(s.p) : null, ...(s.e ? { e: s.e } : {}) })) ?? []
        if (!v || (v.value === '' && v.rpe == null && !v.note.trim() && sets.length === 0)) return []
        return [{ id: crypto.randomUUID(), session_exercise_id: e.id, exercise_id: e.exercise_id, date,
          value: v.value === '' ? null : Number(v.value), ...(edge ? { edge_mm: Number(edge) } : {}), rpe: v.rpe, note: v.note.trim(), sets_done: sets }]
      })
      const opinions = list.flatMap((e) => (said[e.id] ? [{ exerciseId: e.exercise_id, name: exercises.get(e.exercise_id)!.name, opinion: said[e.id]! }] : []))
      // Sin cobertura se queda en el móvil y se envía sola al volver la red
      await pendingSessions.send({
        log: {
          plan_id: detail.plan.id, plan_session_id: day.session.id, week: day.planWeek, scheduled_date: day.scheduledDate,
          date, done, partial: !done, rpe: effort, comment: comment.trim(),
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

  const [progress, setProgress] = useState<Record<string, number>>({}) // lo que lleva el reloj de cada ejercicio
  /** Ejercicio acabado: los kilos salen ya puestos, para no tener que escribirlos si son los que tocaban. */
  const finish = (e: Planned) => {
    if (finished.includes(e.id)) return
    setFinished([...finished, e.id])
    const kg = kilosFor(e, exercises.get(e.exercise_id)!, before, tipFor(e)?.kg)
    if (kg != null && !entries[e.id]?.value) setEntries({ ...entries, [e.id]: { ...(entries[e.id] ?? EMPTY), value: String(kg) } })
  }
  const reopen = (e: Planned) => { setFinished(finished.filter((id) => id !== e.id)); set({ rpe: null }) }
  const goTo = (k: number) => { setI(k); setMore(false); setInfo(null); setOnWall(false); setError(null) }

  const test = se?.load_pct != null && se.test_exercise_id ? latestMark(marks, se.test_exercise_id) : null
  const testName = se?.test_exercise_id ? exercises.get(se.test_exercise_id)?.name ?? 'el test' : ''
  const load = se?.load_pct == null || !se.test_exercise_id ? null
    : test ? `${String(se.load_pct).replace('.', ',')} % de tu ${testName}: ${amount('kg', test.value)}, ${shortDate(test.date)}` : `Haz antes «${testName}» para calcular la carga`
  const tip = se && tipFor(se)
  const unitName = x && MEASURE_UNIT[x.measure]
  const markLabel = unitName ? `Tu marca (${unitName})` : 'Tu marca'
  const edgeField = se && hang(se) && <EdgeSelect value={edgeOf(se) ?? ''} onChange={(v) => { set({ edge: v }); setError(null) }} />
  const kilosField = se && x?.measure === 'kg' && (
    <Kilos label={markLabel} value={entry.value} step={x.category === 'dedos' ? 1 : 2.5} from={latestMark(before, x.id)?.value ?? 0} onChange={(v) => set({ value: v })} />
  )
  const markField = x && x.measure !== 'libre' && x.measure !== 'kg' && (
    <label>{markLabel}<MarkInput label={markLabel} measure={x.measure} value={entry.value} onChange={(v) => set({ value: v })} /></label>
  )
  const nextOne = list[i + 1], nextX = nextOne && exercises.get(nextOne.exercise_id)
  const howto = se && (
    <>
      {se.section && se.section !== 'principal' && <b>{`${SESSION_SECTIONS[se.section as keyof typeof SESSION_SECTIONS] ?? se.section}. `}</b>}
      {se.notes || x?.description?.split('. ')[0]}
      {load && <span className="load">{load}</span>}
      {tip && <span className="load">{tip.text}</span>}
      {se.ce_max && <span className="load">CE: haces lo indicado con margen hasta {se.ce_max}. Solemos quedarnos cortos al estimar cuánto podemos hacer: ajusta con prudencia.</span>}
    </>
  )
  const wallList = se && wall && (se.problem_ids.length > 0 || gradeRange(se)) && (
    <WallProblems problems={wallProblemsFor(wall, se)} sent={sent} onSent={(p, grade) => { setSent((old) => [...old, p.id]); sentGrade(se.id, grade) }} />
  )
  const wallButton = wallList && (
    <button type="button" className="ex-wall" onClick={() => setOnWall(true)}>{se.problem_ids.length ? 'Ver tus bloques' : `Ver bloques de ${gradeRange(se)}`}</button>
  )
  const touched = entries !== initial || finished.length > 0 || i > 0
  useEffect(() => { if (touched) saveDraft(key, { at: Date.now(), i, entries, rpe, comment, finished, sent }) }, [touched, key, i, entries, rpe, comment, finished, sent])
  // Salir de una repetición no desmarca la sesión que ya estaba hecha, ni le cambia el día
  // Se cierra al momento: el borrador ya está en el móvil y el guardado sigue por detrás (si falla, se retoma desde el borrador)
  const exit = () => {
    if (!touched) return onClose()
    const noEdge = missingEdge()
    if (noEdge) return askEdge(noEdge)
    void (log?.done ? save(true, log.date) : save(false))
    onClose()
  }
  // «Atrás» (gesto, botón o Escape) no saca de la sesión sin preguntar; con una hoja encima, la cierra a ella
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    const back = () => { if (document.querySelector('.sheet, .w-visor')) return; if (touched) setAsking(true); else onClose() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') back() }
    window.addEventListener('keydown', onKey)
    const Ctor = (window as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy: () => void } }).CloseWatcher
    const w = Ctor && !asking ? new Ctor() : null
    if (w) w.onclose = back
    return () => { window.removeEventListener('keydown', onKey); w?.destroy() }
  }, [touched, asking, onClose])

  /** Al acabar un ejercicio: qué tal ha ido y con cuántos kilos, sobre el último descanso. */
  const ending = (e: Planned, it: Exercise) => ({ sets, more: another }: Ended) => {
    const easy = Boolean(another && entry.rpe != null && entry.rpe < 7)
    const pass = () => { const noEdge = missingEdge([e]); if (noEdge) askEdge(noEdge); else goTo(i + 1) }
    return (
      <>
        <div className="run-sheet" role="dialog" aria-label={`${it.name}, hecho`}>
          <h3 className="hecho">{OK}{it.name}{e.sets_max ? `, ${sets} ${sets === 1 ? 'serie' : 'series'}` : ''}</h3>
          <p className="muted">¿Qué tal ha ido?</p>
          <Efforts label="Qué tal ha ido el ejercicio" value={entry.rpe} onPick={(n) => set({ rpe: n })} hints={another && ['Haz otra', 'Como debía', 'Casi no puedo']} />
          {it.is_test && (edgeField || markField) && <div className="sheet-form">{edgeField}{markField}</div>}
          {kilosField}
          {wallButton}
          {error && <p role="alert" className="error">{error}</p>}
          <button type="button" className="done-go" disabled={entry.rpe == null} onClick={easy ? () => { reopen(e); another!() } : pass}>
            {entry.rpe == null ? 'Elige qué tal ha ido' : easy ? 'Hacer otra serie' : nextOne ? 'Siguiente ejercicio' : 'Terminar'}
          </button>
          <button type="button" className="link" onClick={() => setMore(true)}>Apuntar más detalles</button>
        </div>
        {more && (
          <Sheet title={it.name} x onClose={() => setMore(false)}>
            <div className="sheet-form">
              <span className="field-label">Esfuerzo exacto, del 1 al 10</span>
              <Rpe label="Esfuerzo del ejercicio" value={entry.rpe} onChange={(n) => set({ rpe: n })} />
              {setRows > 0 && (
                <fieldset className="ce-sets">
                  <legend>Esfuerzo por serie ({unit}): hechas y cuántas podrías</legend>
                  {Array.from({ length: setRows }, (_, n) => (
                    <div key={n} className="ce-set">
                      <span className="muted">Serie {n + 1}</span>
                      <input type="number" inputMode="numeric" min={0} max={3600} aria-label={`Serie ${n + 1}: hechas`} placeholder={String(e.work_s ?? e.reps ?? '')}
                        value={entry.sets[n]?.d ?? ''} onChange={(ev) => setCe(n, { d: ev.target.value })} />
                      <span>de</span>
                      <input type="number" inputMode="numeric" min={0} max={3600} aria-label={`Serie ${n + 1}: posibles`} placeholder={String(e.ce_max)}
                        value={entry.sets[n]?.p ?? ''} onChange={(ev) => setCe(n, { p: ev.target.value })} />
                    </div>
                  ))}
                </fieldset>
              )}
              {!it.is_test && markField}
              <label>Nota<input maxLength={500} value={entry.note} onChange={(ev) => set({ note: ev.target.value })} /></label>
            </div>
            {athlete && !it.is_test && (!e.section || e.section === 'principal') && (
              <>
                <div className="chips" role="group" aria-label="Algo no va con este ejercicio">
                  {([['molesta', 'Me molesta'], ...(swapFor(it.name, athlete.answers) ? [['gusta', 'No me gusta']] : [])] as [Opinion, string][]).map(([key, text]) => (
                    <button key={key} type="button" aria-pressed={said[e.id] === key}
                      onClick={() => setSaid(({ [e.id]: old, ...rest }) => (old === key ? rest : { ...rest, [e.id]: key }))}>{text}</button>
                  ))}
                </div>
                {said[e.id] === 'molesta' && <p className="muted">Lo quito de tu plan. Si sigue molestando, ve a un fisio.</p>}
                {said[e.id] === 'gusta' && <p className="muted">{`La próxima vez harás «${swapFor(it.name, athlete.answers)!.name}».`}</p>}
              </>
            )}
            <div className="sheet-actions">
              <button type="button" onClick={() => setMore(false)}>Listo</button>
              {easy && <button type="button" className="secondary" onClick={pass}>Seguir sin hacer otra serie</button>}
              <button type="button" className="link" onClick={() => { setMore(false); reopen(e); setRound(round + 1) }}>Repetir el ejercicio</button>
              {i > 0 && <button type="button" className="link" onClick={() => goTo(i - 1)}>Ejercicio anterior</button>}
            </div>
          </Sheet>
        )}
      </>
    )
  }

  // ── Final: lo que has mejorado, la sesión entera y si algo molesta, en una sola pantalla
  const { wins, main } = sessionWins(list.map((e) => ({ exercise: exercises.get(e.exercise_id)!, value: entries[e.id]?.value ? Number(entries[e.id]!.value) : null, edge: edgeOf(e) ? Number(edgeOf(e)) : null }))
    .filter((e) => e.exercise), before)
  const rows = (wins.length ? wins.slice(0, 2) : main ? [main] : [])
  const effort = rpe ?? sessionEffort(list.map((e) => entries[e.id]?.rpe ?? null))
  const week = weekCount(days, day, today)

  return (
    <div className="session-run" role="dialog" aria-modal="true" aria-label={day.session.title}>
      <header>
        <button type="button" className="round" aria-label="Guardar y salir" disabled={busy} onClick={exit}>✕</button>
        <span><small>{se ? `Ejercicio ${i + 1} de ${list.length} · ${nextX ? `Luego: ${nextX.name}` : 'Es lo último'}` : day.session.title}</small></span>
        <button type="button" className="round sound-btn" aria-pressed={sound} aria-label={sound ? 'Silenciar el sonido del entreno' : 'Activar el sonido del entreno'} onClick={() => setTrainingSound(!sound)}><SpeakerIcon on={sound} /></button>
        <div className="run-bar" aria-hidden="true">
          {list.map((e, k) => <i key={e.id}><b style={{ width: `${(k < i ? 1 : k === i ? (finished.includes(e.id) ? 1 : progress[e.id] ?? 0) : 0) * 100}%` }} /></i>)}
        </div>
      </header>
      {draft && se && i === draft.i && entries === draft.entries && <p className="muted">Retomas la sesión donde la dejaste.</p>}
      {error && se && !finished.includes(se.id) && <p role="alert" className="error">{error}</p>}
      {asking && (
        <Sheet title="¿Salir de la sesión?" onClose={() => setAsking(false)}>
          <p className="muted">Lo que llevas apuntado se guarda y puedes retomarla cuando quieras.</p>
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={exit}>Guardar y salir</button>
            <button type="button" className="link" onClick={() => setAsking(false)}>Seguir entrenando</button>
          </div>
        </Sheet>
      )}
      {se && x ? (
        <section key={`${se.id} ${round}`} aria-label={x.name}>
          <Timer steps={timerSteps(se, !x.is_test && Boolean(nextOne))} sets={se.sets ?? 1} reps={se.work_s && se.rest_s ? se.reps ?? 1 : 1} verb={x.category === 'dedos' ? 'Cuelga' : 'Trabaja'}
            name={x.name} facts={facts(se)} howto={howto} wall={wallButton} finished={finished.includes(se.id)}
            figure={(hidden) => <LiveFigure name={x.name} category={x.category} hidden={hidden}><button type="button" className="round" aria-label="Cómo se hace" onClick={() => setInfo(x)}>i</button></LiveFigure>}
            send={(serie) => <SendVideo owner={detail.plan.owner_id} exercise={x} serie={serie} detail={kilosText(se, before, tipFor(se)?.kg)} />}
            after={nextX && <div className="luego"><Miniature name={nextX.name} category={nextX.category} /><span><small>Luego</small><b>{nextX.name}</b><small>{facts(nextOne)}</small></span></div>}
            end={ending(se, x)} onOver={() => finish(se)} onProgress={(f) => setProgress((old) => ({ ...old, [se.id]: f }))} />
          {onWall && <Sheet title={x.name} x onClose={() => setOnWall(false)}>{wallList}</Sheet>}
        </section>
      ) : (
        <Sheet full x title="¡Hecho!" onBack={list.length ? () => goTo(list.length - 1) : undefined} backLabel="Volver al último ejercicio"
          onClose={() => { if (!busy) void (effort == null ? exit() : save(true, today, effort)) }}>
          <span className="done-ring ok" aria-hidden="true">{OK}</span>
          <p className="sub">{!navigator.onLine ? 'Sin cobertura: se enviará sola'
            : [day.session.title, wins.length > 2 ? `${wins.length} mejoras` : list.length > 0 && `${list.length} ${list.length === 1 ? 'ejercicio' : 'ejercicios'}`].filter(Boolean).join(' · ')}</p>
          <div className="won">
            <ul>
              {rows.map((w) => (
                <li key={w.id}><Miniature name={w.name} category={exercises.get(w.id)?.category} /><span className="dat">{w.name}<small>{w.text}</small></span>{w.plus && <span className="mas">{w.plus}</span>}</li>
              ))}
              <li><span className="ex-thumb fig cal" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 6h14v14H5zM5 10h14M9 3v5M15 3v5" /></svg></span>
                <span className="dat">Esta semana<small>{`${week.done} de ${week.of} ${week.of === 1 ? 'sesión' : 'sesiones'}`}</small></span></li>
            </ul>
          </div>
          <div className="fin">
            <p className="pregunta">¿Qué tal la sesión entera?</p>
            <Efforts label="Esfuerzo de la sesión" value={effort} onPick={setRpe} />
            <textarea rows={2} maxLength={1000} aria-label="Comentario" placeholder={own ? '¿Alguna molestia? Apúntala aquí' : '¿Alguna molestia? Cuéntaselo a tu entrenador'} value={comment} onChange={(e) => setComment(e.target.value)} />
            {error && <p role="alert" className="error">{error} <button type="button" className="link" onClick={onClose}>Salir sin guardar</button></p>}
            <button type="button" className="done-go" disabled={busy || effort == null} onClick={() => save(true, today, effort)}>{effort == null ? 'Elige cómo ha ido' : 'Guardar'}</button>
          </div>
        </Sheet>
      )}
      {info && se && (
        <ExerciseSheet exercise={info} send={{ owner: detail.plan.owner_id, detail: kilosText(se, before, tipFor(se)?.kg) }} onClose={() => setInfo(null)}>
          <div className="row-buttons">
            {i > 0 && <button type="button" className="secondary" onClick={() => goTo(i - 1)}>Ejercicio anterior</button>}
            <button type="button" className="secondary" onClick={() => { setInfo(null); finish(se); setRound(round + 1) }}>Dar por terminado</button>
          </div>
        </ExerciseSheet>
      )}
    </div>
  )
}
