import { useEffect, useRef, useState, type ReactNode } from 'react'
import { listWallProblems, type Exercise, type ExerciseLog, type SessionExercise } from '../data/training.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { bump, clock, fieldsFor, LIMITS, tap, tidy, type Field, type NumberField } from '../lib/numbers.ts'
import { EXERCISE_CATEGORIES, inWeek, latestMark, loadFromTest, SESSION_SECTIONS, type ExerciseCategory, type WallProblem } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { Miniature } from './anim/Miniature.tsx'
import { Stepper } from './Stepper.tsx'
import { useLeaving } from './useLeaving.ts'

/** Qué hacer después de guardar. */
export type Next = 'cerrar' | 'otro' | 'subir' | 'bajar' | 'quitar'

const kilos = (v: number) => `${String(v).replace('.', ',')} kg`
const WORK: Record<string, string> = { dedos: 'colgando', core: 'aguantando', movilidad: 'aguantando' }
/** Los topes y extras de «Más opciones»: cómo se llaman y qué dicen sin nada puesto. */
const MORE: Partial<Record<Field, [title: string, empty: string]>> = {
  sets: ['Series', 'Sin decir'], reps: ['Repeticiones', 'Sin decir'], work_s: ['Tiempo de trabajo', 'Sin decir'], rest_s: ['Descanso entre repeticiones', 'Sin decir'],
  set_rest_s: ['Descanso', 'Sin decir'], load: ['Peso', 'Sin peso'], sets_max: ['Series, hasta', 'Sin tope'], reps_max: ['Repeticiones, hasta', 'Sin tope'],
  ce_max: ['Cuántas podría hacer', 'Sin decir'], rpe_target: ['Esfuerzo que buscas', 'Sin decir'], section: ['Parte de la sesión', ''], notes: ['Nota', 'Sin nota'],
  grade_min: ['Grado, desde', 'Cualquiera'], grade_max: ['Grado, hasta', 'Cualquiera'], problem_ids: ['Bloques del muro', 'Cualquiera'],
}

/** Los números de un ejercicio dentro de una sesión. Al salir, por donde sea, se guarda. */
export function ExerciseNumbers({ value, exercise, exercises, weeks, phase, person, again, onDone, onLost }: {
  value: SessionExercise; exercise: Exercise; exercises: Exercise[]
  /** Las semanas de la fase, para ver cómo sube el peso (`own`: retocada, lleva el suyo). Null si no puede subir */
  weeks: { n: number; own: boolean }[] | null; phase: string
  /** De quién es el plan, para decir sus kilos. Null si es una plantilla o de un grupo; sin nombre, uno mismo */
  person: { name: string | null; marks: ExerciseLog[] } | null
  /** Lo que no se pudo guardar al irse con el gesto de volver, para seguir por ahí */
  again?: { value: SessionExercise; error: string } | null
  /** Recibe el mismo objeto si no se ha tocado nada. Si falla, la hoja sigue abierta */
  onDone: (v: SessionExercise, next: Next) => Promise<void>
  /** Se fue con el gesto de volver y no se pudo guardar */
  onLost?: (v: SessionExercise, error: string) => void
}) {
  const [v, setV] = useState(again?.value ?? value)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(again?.error ?? null)
  const [all, setAll] = useState(Boolean(value.sets_max || value.reps_max || value.ce_max || value.rpe_target || (value.notes && exercise.measure !== 'libre')))
  const [open, setOpen] = useState<Field[]>([]) // filas de «Más opciones» ya desplegadas
  // Lo que va a la vista se decide al abrir: si no, un número cambiaría de sitio al tocarlo
  const [{ main, more }] = useState(() => fieldsFor(exercise, value))

  const out = useRef(false) // ya se está guardando: al irse no hay que repetirlo
  const why = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo guardar')
  async function done(next: Next) {
    if (out.current) return
    out.current = true
    setBusy(true)
    setError(null)
    try {
      await onDone(v === value ? value : tidy(v), next)
    } catch (e) {
      setError(why(e))
      out.current = false
    }
    setBusy(false)
  }
  useLeaving(() => { if (!out.current && v !== value) onDone(tidy(v), 'cerrar').catch((e) => onLost?.(tidy(v), why(e))) })

  const step = (f: NumberField) => (dir: 1 | -1) => setV(tap(v, f, dir, exercise.category))
  const typed = (f: 'sets' | 'reps' | 'sets_max' | 'reps_max' | 'load') => (n: number | null) => {
    const pct = f === 'load' && v.load_pct != null
    if (n == null && (pct || f === 'sets' || f === 'reps')) return // a medio escribir
    const [min, max] = LIMITS[pct ? 'pct' : f]
    const ok = n == null ? null : Math.min(max, Math.max(min, f === 'load' ? Math.round(n * 10) / 10 : Math.round(n)))
    // Los topes se ajustan al guardar: escribiendo «12», el 1 no puede llevarse nada por delante
    setV({ ...v, [pct ? 'load_pct' : f === 'load' ? 'load_kg' : f]: ok })
  }

  const kgTests = exercises.filter((x) => x.is_test && x.measure === 'kg' && x.id !== exercise.id)
  const own = kgTests.filter((x) => x.category === exercise.category)
  const test = exercises.find((x) => x.id === v.test_exercise_id)
  const byTest = v.load_pct != null
  const byTestOn = (on: boolean) => setV({ ...v, load_step: null, load_kg: null, load_pct: on ? 80 : null, test_exercise_id: on ? (own[0] ?? kgTests[0])!.id : null })
  const mark = person && test ? latestMark(person.marks, test.id) : null
  const gets = mark && loadFromTest(v.load_pct ?? 0, mark.value)
  const testLine = !person ? 'A cada uno le saldrá según su test'
    : mark ? (person.name ? `${person.name} hizo ${kilos(mark.value)}: le saldrán ${kilos(gets!)}` : `Hiciste ${kilos(mark.value)}: te saldrán ${kilos(gets!)}`)
    : person.name ? `${person.name} aún no ha hecho ese test` : 'Aún no has hecho ese test'

  const loadStep = v.load_step ?? 0
  const rises = weeks && weeks.length > 1 && (v.load_kg ?? v.load_pct) != null && (
    <>
      <Stepper className={loadStep ? 'sube' : 'igual'} name="cada semana" label={loadStep > 0 ? 'sube cada semana' : loadStep < 0 ? 'baja cada semana' : 'cada semana'}
        text={loadStep ? `${loadStep > 0 ? '+' : '−'}${byTest ? `${String(Math.abs(loadStep)).replace('.', ',')} %` : kilos(Math.abs(loadStep))}` : 'Igual'}
        onStep={(dir) => setV({ ...v, load_step: Math.max(-50, Math.min(50, bump('load', loadStep, dir, exercise.category)!)) || null })} />
      {loadStep !== 0 && (
        <>
          <ol className="semanas" aria-label="Semana a semana">
            {weeks.map(({ n, own }) => {
              const w = inWeek(v, n)
              return <li key={n}><small>Semana {n}</small><b>{own ? '•' : String(w.load_pct ?? w.load_kg).replace('.', ',').replace('-', '−')}</b></li>
            })}
          </ol>
          <p className="muted centro">{`${byTest ? '% de su test' : 'kg'} en cada semana de ${phase}`}</p>
          {weeks.some((w) => w.own) && <p className="muted centro">• retocada: lleva su propio peso</p>}
        </>
      )}
    </>
  )

  const control = (f: Field): ReactNode => {
    switch (f) {
      case 'sets': return <Stepper label={v.sets === 1 ? 'serie' : 'series'} name="series" value={v.sets} empty="Sin decir" onType={typed(f)} onStep={step(f)} />
      case 'reps': return <Stepper label={exercise.measure === 'grado' ? 'bloques por serie' : 'repeticiones'} value={v.reps} empty="Sin decir" onType={typed(f)} onStep={step(f)} />
      case 'sets_max': return <Stepper label="series, hasta" value={v.sets_max ?? null} empty="Sin tope" onType={typed(f)} onStep={step(f)} />
      case 'reps_max': return <Stepper label="repeticiones, hasta" value={v.reps_max ?? null} empty="Sin tope" onType={typed(f)} onStep={step(f)} />
      case 'work_s': return <Stepper label={WORK[exercise.category] ?? 'de trabajo'} text={v.work_s ? clock(v.work_s) : 'Sin decir'} onStep={step(f)} />
      case 'rest_s': return <Stepper label="descanso entre repeticiones" text={v.rest_s == null ? 'Sin decir' : clock(v.rest_s)} onStep={step(f)} />
      case 'set_rest_s': return <Stepper label="descanso" text={v.set_rest_s ? clock(v.set_rest_s) : 'Sin decir'} onStep={step(f)} />
      case 'ce_max': return <Stepper label="podría hacer" text={v.ce_max == null ? 'Sin decir' : v.work_s ? clock(v.ce_max) : String(v.ce_max)} onStep={step(f)} />
      case 'rpe_target': return <Stepper label="esfuerzo que buscas" text={v.rpe_target ? `${v.rpe_target} de 10` : 'Sin decir'} onStep={step(f)} />
      case 'grade_min': case 'grade_max': return <Stepper label={f === 'grade_min' ? 'grado, desde' : 'grado, hasta'} text={v[f] == null ? 'Cualquiera' : FONT_GRADES[v[f]]!} onStep={step(f)} />
      case 'load': return (
        <div className="peso">
          {(own.length > 0 || byTest) && !exercise.is_test && (
            <div className="seg" role="group" aria-label="Cómo se dice el peso">
              <button type="button" aria-pressed={!byTest} onClick={() => byTest && byTestOn(false)}>En kg</button>
              <button type="button" aria-pressed={byTest} onClick={() => !byTest && byTestOn(true)}>% de su test</button>
            </div>
          )}
          {byTest
            ? <Stepper label={`de su test de ${(EXERCISE_CATEGORIES[test?.category as ExerciseCategory] ?? 'fuerza').toLowerCase()}`} name="% de su test" value={v.load_pct} empty="0" unit="%" onType={typed(f)} onStep={step(f)} />
            : <Stepper label={(v.load_kg ?? 0) < 0 ? 'peso, de ayuda' : 'peso'} name="peso" value={v.load_kg} empty="Sin peso" unit="kg" onType={typed(f)} onStep={step(f)} />}
          {byTest && (own.length !== 1 || own[0]!.id !== v.test_exercise_id) && (
            <MenuSelect label="Test" chosen={v.test_exercise_id ? [v.test_exercise_id] : []} options={kgTests.map((t) => ({ value: t.id, label: t.name }))}
              onChange={([t]) => t && setV({ ...v, test_exercise_id: t })} />
          )}
          {byTest && <p className="muted centro">{testLine}</p>}
        </div>
      )
      case 'problem_ids': return <WallPick ids={v.problem_ids} onChange={(problem_ids) => setV({ ...v, problem_ids })} />
      case 'section': return (
        <div className="chips44" role="group" aria-label="Parte de la sesión">
          {Object.entries(SESSION_SECTIONS).map(([k, label]) => <button key={k} type="button" aria-pressed={(v.section ?? 'principal') === k} onClick={() => setV({ ...v, section: k })}>{label}</button>)}
        </div>
      )
      case 'notes': return (
        <label className="nota">{exercise.measure === 'libre' ? 'Qué tiene que hacer' : 'Nota'}
          <textarea rows={3} maxLength={1000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
        </label>
      )
    }
  }
  const says = (f: Field): string => f === 'section' ? SESSION_SECTIONS[(v.section ?? 'principal') as keyof typeof SESSION_SECTIONS]
    : f === 'notes' ? v.notes || MORE.notes![1]
    : f === 'rpe_target' && v.rpe_target ? `${v.rpe_target} de 10`
    : f === 'ce_max' && v.ce_max ? (v.work_s ? clock(v.ce_max) : String(v.ce_max))
    : (f === 'sets_max' || f === 'reps_max') && v[f] ? String(v[f])
    : MORE[f]![1]
  /** Una fila que, al tocarla, deja su sitio al control. */
  const row = (f: Field) => open.includes(f) ? <li key={f} className="abierta">{control(f)}</li> : (
    <li key={f}><button type="button" className="rowlink" onClick={() => setOpen([...open, f])}><span className="txt">{MORE[f]![0]}</span> <span className="val">{f === 'problem_ids' && v.problem_ids.length ? `${v.problem_ids.length} elegidos` : says(f)}</span></button></li>
  )

  return (
    <Sheet title={exercise.name} onClose={() => void done('cerrar')}>
      <div className="ej-cab">
        <Miniature name={exercise.name} category={exercise.category} />
        <p><b aria-hidden="true">{exercise.name}</b><small>{EXERCISE_CATEGORIES[exercise.category as ExerciseCategory]}</small></p>
      </div>
      <div className="numeros">
        {main.filter((f) => f !== 'problem_ids').map((f) => <div key={f}>{control(f)}</div>)}
        {rises}
      </div>
      {main.includes('problem_ids') && <ul className="grupo ops">{row('problem_ids')}</ul>}
      {all ? (
        <>
          <ul className="grupo ops">
            {more.map(row)}
            {!main.includes('load') || own.length > 0 || byTest || kgTests.length === 0 || exercise.is_test ? null : (
              <li><button type="button" className="rowlink" onClick={() => byTestOn(true)}><span className="txt">Peso según un test</span> <span className="val">No</span></button></li>
            )}
          </ul>
          <div className="row-buttons centro">
            <button type="button" className="link" disabled={busy} onClick={() => void done('subir')}>Subir</button>
            <button type="button" className="link" disabled={busy} onClick={() => void done('bajar')}>Bajar</button>
            <button type="button" className="link danger" disabled={busy} onClick={() => void done('quitar')}>Quitar de la sesión</button>
          </div>
        </>
      ) : <button type="button" className="link centro" onClick={() => setAll(true)}>Más opciones</button>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="par fin2">
        <button type="button" className="secondary" disabled={busy} onClick={() => void done('otro')}>Añadir otro</button>
        <button type="button" disabled={busy} onClick={() => void done('cerrar')}>Listo</button>
      </div>
    </Sheet>
  )
}

/** Los bloques de la pared activa que tiene que hacer; sin elegir, cualquiera de ese grado. */
function WallPick({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const [wall, setWall] = useState<WallProblem[]>()
  useEffect(() => {
    let alive = true
    listWallProblems().then((w) => { if (alive) setWall(w) }).catch(() => { if (alive) setWall([]) })
    return () => { alive = false }
  }, [])
  const label = (w: WallProblem) => `${w.name} · ${FONT_GRADES[w.grade]}`
  const picked = ids.flatMap((id) => wall?.filter((w) => w.id === id) ?? [])
  return (
    <div className="wall-pick" role="group" aria-label="Bloques del muro">
      <p className="muted">{ids.length ? 'Solo estos bloques de la pared activa:' : 'Vale cualquiera de la pared activa en ese grado.'}</p>
      {picked.length > 0 && (
        <div className="chips">{picked.map((w) => <button key={w.id} type="button" aria-label={`Quitar ${w.name}`} onClick={() => onChange(ids.filter((x) => x !== w.id))}>{label(w)} ×</button>)}</div>
      )}
      {wall && wall.length > ids.length && ids.length < 20 && (
        <MenuSelect label="Añadir bloque del muro" text="Añadir bloque del muro" chosen={[]} options={wall.filter((w) => !ids.includes(w.id)).map((w) => ({ value: w.id, label: label(w) }))}
          onChange={([id]) => id && onChange([...ids, id])} />
      )}
    </div>
  )
}
