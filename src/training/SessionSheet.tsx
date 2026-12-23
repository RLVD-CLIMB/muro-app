import { useEffect, useState, type FormEvent } from 'react'
import {
  deleteSession, deleteSessionExercise, listWallProblems, saveSession, saveSessionExercise, type Exercise, type PlanDetail, type SessionExercise,
} from '../data/training.ts'
import { FONT_GRADES, GRADE_OPTIONS } from '../lib/grades.ts'
import { hueOf, kindLabel, orderWarnings, prescriptionText, SESSION_KINDS, SESSION_SECTIONS, sortBySection, WEEKDAYS, type WallProblem } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { KindIcon, kindProps } from './kinds.tsx'
import { ask } from '../ui/ask.ts'

type Props = {
  detail: PlanDetail; blockId: string; week: number | null; weekday: number; sessionId?: string; exercises: Exercise[]
  onClose: () => void; onChanged: (newSessionId?: string) => Promise<unknown>
}

/** Una sesión del plan: título, tipo y día, y sus ejercicios con la prescripción de cada uno. */
export function SessionSheet({ detail, blockId, week, weekday, sessionId, exercises, onClose, onChanged }: Props) {
  const session = detail.sessions.find((s) => s.id === sessionId)
  const [v, setV] = useState({ title: session?.title ?? '', kind: session?.kind ?? 'dedos', weekday: session?.weekday ?? weekday, notes: session?.notes ?? '' })
  const [editing, setEditing] = useState<SessionExercise | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // En una sesión nueva los ejercicios esperan aquí hasta guardar, para verlo todo en una pantalla
  const [draft, setDraft] = useState<SessionExercise[]>([])
  const list = session ? sortBySection(detail.exercises.filter((e) => e.session_id === sessionId)) : draft
  const byId = new Map(exercises.map((x) => [x.id, x]))

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    const title = v.title.trim() || kindLabel(v.kind)
    run(async () => {
      const saved = await saveSession({ ...v, title, ...(session ? {} : { block_id: blockId, week, position: 0 }) }, session?.id)
      if (!session) {
        for (const [position, { id: _, session_id: __, ...rest }] of draft.entries()) await saveSessionExercise({ ...rest, session_id: saved.id, position })
      }
      await onChanged()
      onClose()
    })
  }
  const swap = (a: SessionExercise, b: SessionExercise | undefined) => b && (session ? run(async () => {
    await saveSessionExercise({ position: b.position }, a.id)
    await saveSessionExercise({ position: a.position }, b.id)
    await onChanged()
  }) : setDraft(draft.map((e) => (e === a ? b : e === b ? a : e))))
  const drop = (e: SessionExercise) => (session ? run(async () => { await deleteSessionExercise(e.id); await onChanged() }) : setDraft(draft.filter((x) => x !== e)))

  const hue = hueOf(v.kind)
  // Los objetivos propios que ya usa este plan se pueden volver a elegir
  const own = new Map(detail.sessions.filter((s) => hueOf(s.kind) != null).map((s) => [`${s.kind}|${s.title}`, s]))
  if (editing) {
    return (
      <PrescriptionForm value={editing} exercise={byId.get(editing.exercise_id)} tests={exercises.filter((x) => x.is_test)}
        onCancel={() => setEditing(null)}
        onSave={(p) => (session
          ? run(async () => { await saveSessionExercise(p, editing.id); await onChanged(); setEditing(null) })
          : (setDraft(draft.map((e) => (e.id === editing.id ? { ...e, ...p } : e))), setEditing(null)))} />
    )
  }

  return (
    <Sheet title={session ? session.title : 'Nueva sesión'} onClose={onClose}>
      <form id="session-form" className="sheet-form" onSubmit={submit}>
        <label>Tipo
          <MenuSelect label="Tipo" chosen={[hue == null ? v.kind : own.has(`${v.kind}|${v.title}`) ? `${v.kind}|${v.title}` : 'propio']}
            options={[...Object.entries(SESSION_KINDS).map(([value, label]) => ({ value, label })),
              ...[...own].map(([value, s]) => ({ value, label: s.title })), { value: 'propio', label: 'Objetivo propio nuevo' }]}
            onChange={([k]) => {
              const used = own.get(k!)
              setV({ ...v, kind: used ? used.kind : k === 'propio' ? 'color-330' : k!, title: used ? used.title : k === 'propio' ? '' : v.title })
            }} />
        </label>
        <label>{hue == null ? 'Título' : 'Nombre del objetivo'}<input maxLength={60} required={hue != null} placeholder={hue == null ? kindLabel(v.kind) : 'Placa, hombro, cadera…'} value={v.title}
          onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
        {hue != null && (
          <>
            <label>Color<input type="range" className="hue" min={0} max={345} step={15} value={hue} onChange={(e) => setV({ ...v, kind: `color-${e.target.value}` })} /></label>
            <p className="goal-preview" {...kindProps(v.kind)}><KindIcon kind={v.kind} /> Así se verá en tu plan</p>
          </>
        )}
        <label>Día
          <MenuSelect label="Día" chosen={[String(v.weekday)]} options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))}
            onChange={([d]) => setV({ ...v, weekday: Number(d) })} />
        </label>
        <label>Notas<textarea rows={2} maxLength={2000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></label>
      </form>

      <>
          <h3>Ejercicios</h3>
          {orderWarnings(list.flatMap((e) => byId.get(e.exercise_id) ?? [])).map((w) => <p key={w} className="warn">Consejo: {w}</p>)}
          <ol className="session-exercises" aria-label="Ejercicios de la sesión">
            {list.map((e, i) => (
              <li key={e.id}>
                <strong>{byId.get(e.exercise_id)?.name ?? 'Ejercicio'}</strong>
                {e.section && e.section !== 'principal' && <span className="muted">{SESSION_SECTIONS[e.section as keyof typeof SESSION_SECTIONS] ?? e.section}</span>}
                <span className="muted">{prescriptionText(e) || 'Sin prescripción'}</span>
                <div className="row-buttons">
                  <button type="button" className="link" disabled={busy || i === 0} aria-label="Subir" onClick={() => swap(e, list[i - 1])}>↑</button>
                  <button type="button" className="link" disabled={busy || i === list.length - 1} aria-label="Bajar" onClick={() => swap(e, list[i + 1])}>↓</button>
                  <button type="button" className="link" onClick={() => setEditing(e)}>Editar</button>
                  <button type="button" className="link danger" disabled={busy} onClick={() => drop(e)}>Quitar</button>
                </div>
              </li>
            ))}
          </ol>
          <MenuSelect label="Añadir ejercicio" text="Añadir ejercicio" chosen={[]}
            options={exercises.map((x) => ({ value: x.id, label: x.name }))}
            onChange={([x]) => {
              if (!x) return
              const base = { position: Math.max(-1, ...list.map((e) => e.position)) + 1, exercise_id: x, sets: 3,
                section: byId.get(x)?.category === 'calentamiento' ? 'calentamiento' : 'principal' }
              if (!session) {
                const added = { id: `nuevo-${draft.length}-${Date.now()}`, session_id: '', test_exercise_id: null, problem_ids: [], notes: '', reps: null, work_s: null, rest_s: null, set_rest_s: null,
                  load_kg: null, load_pct: null, rpe_target: null, grade_min: null, grade_max: null, ...base }
                setDraft([...draft, added])
                setEditing(added)
                return
              }
              run(async () => {
                const added = await saveSessionExercise({ session_id: session.id, ...base })
                await onChanged()
                setEditing(added)
              })
            }} />
      </>
      {error && <p role="alert" className="error">{error}</p>}
      {/* Guardar va lo último de todo, debajo de los ejercicios */}
      <div className="sheet-actions">
        <button type="submit" form="session-form" disabled={busy}>Guardar sesión</button>
        {session && (
          <button type="button" className="secondary danger" disabled={busy}
            onClick={async () => { if (await ask('¿Borrar esta sesión?', 'Borrar sesión')) void run(async () => { await deleteSession(session.id); await onChanged(); onClose() }) }}>Borrar sesión</button>
        )}
        <button type="button" className="link" onClick={onClose}>Cerrar</button>
      </div>
    </Sheet>
  )
}

const NUMBERS = [
  ['sets', 'Series', 50], ['sets_max', 'Series hasta (opcional)', 50], ['reps', 'Repeticiones', 500], ['reps_max', 'Repeticiones hasta (opcional)', 500],
  ['work_s', 'Trabajo (s)', 3600], ['ce_max', 'Esfuerzo CE: máximo posible', 3600],
  ['rest_s', 'Descanso entre reps (s)', 3600], ['set_rest_s', 'Descanso entre series (s)', 3600], ['rpe_target', 'RPE objetivo (1–10)', 10],
] as const

function PrescriptionForm({ value, exercise, tests, onSave, onCancel }: {
  value: SessionExercise; exercise?: Exercise; tests: Exercise[]; onSave: (p: Partial<SessionExercise>) => void; onCancel: () => void
}) {
  const [v, setV] = useState(value)
  const [load, setLoad] = useState<'none' | 'kg' | 'pct'>(value.load_pct != null ? 'pct' : value.load_kg != null ? 'kg' : 'none')
  const num = (s: string) => (s.trim() === '' ? null : Number(s))
  const climbing = exercise?.measure === 'grado'
  const [wall, setWall] = useState<WallProblem[]>()
  useEffect(() => {
    if (!climbing) return
    let alive = true
    listWallProblems().then((w) => { if (alive) setWall(w) }).catch(() => { if (alive) setWall([]) })
    return () => { alive = false }
  }, [climbing])
  const picked = v.problem_ids.flatMap((id) => wall?.filter((w) => w.id === id) ?? [])

  function submit(e: FormEvent) {
    e.preventDefault()
    const { sets, sets_max, reps, reps_max, ce_max, section, work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes } = v
    onSave({
      sets, sets_max, reps, reps_max, ce_max, section, work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes: notes.trim(),
      load_kg: load === 'kg' ? v.load_kg : null,
      load_pct: load === 'pct' ? v.load_pct : null,
      test_exercise_id: load === 'pct' ? v.test_exercise_id : null,
    })
  }

  return (
    <Sheet title={exercise?.name ?? 'Ejercicio'} onClose={onCancel}>
      <form className="sheet-form prescription" onSubmit={submit}>
        <div className="grid-2">
          {NUMBERS.map(([key, label, max]) => (
            <label key={key}>{label}
              <input type="number" inputMode="numeric" min={key === 'rpe_target' ? 1 : 0} max={max} value={v[key] ?? ''}
                onChange={(e) => setV({ ...v, [key]: num(e.target.value) })} />
            </label>
          ))}
        </div>
        <p className="muted">Carácter de esfuerzo (CE): 10 hechas de 14 posibles se escribe 10(14) — pon 10 en repeticiones (o en trabajo, si son segundos) y 14 aquí. Solemos quedarnos cortos al estimar lo que podemos hacer.</p>
        <label>Sección de la sesión
          <MenuSelect label="Sección de la sesión" chosen={[v.section ?? 'principal']}
            options={Object.entries(SESSION_SECTIONS).map(([value, label]) => ({ value, label }))}
            onChange={([sec]) => setV({ ...v, section: sec ?? 'principal' })} />
        </label>
        <div className="seg" role="group" aria-label="Carga">
          <button type="button" aria-pressed={load === 'none'} onClick={() => setLoad('none')}>Sin carga</button>
          <button type="button" aria-pressed={load === 'kg'} onClick={() => setLoad('kg')}>kg</button>
          <button type="button" aria-pressed={load === 'pct'} onClick={() => setLoad('pct')} disabled={tests.length === 0}>% del test</button>
        </div>
        {load === 'kg' && (
          <label>Lastre en kg (negativo = asistencia)
            <input type="number" step="0.5" min={-200} max={500} value={v.load_kg ?? ''} onChange={(e) => setV({ ...v, load_kg: num(e.target.value) })} />
          </label>
        )}
        {load === 'pct' && (
          <>
            <label>% del test
              <input type="number" step="0.5" min={0} max={200} value={v.load_pct ?? ''} onChange={(e) => setV({ ...v, load_pct: num(e.target.value) })} />
            </label>
            <label>Test de referencia
              <MenuSelect label="Test de referencia" chosen={v.test_exercise_id ? [v.test_exercise_id] : []}
                options={tests.map((t) => ({ value: t.id, label: t.name }))} onChange={([t]) => setV({ ...v, test_exercise_id: t ?? null })} />
            </label>
          </>
        )}
        {climbing && (
          <div className="grid-2">
            <label>Grado desde
              <MenuSelect label="Grado desde" chosen={v.grade_min != null ? [String(v.grade_min)] : []} options={GRADE_OPTIONS}
                onChange={([g]) => setV({ ...v, grade_min: Number(g) })} />
            </label>
            <label>Grado hasta
              <MenuSelect label="Grado hasta" chosen={v.grade_max != null ? [String(v.grade_max)] : []} options={GRADE_OPTIONS}
                onChange={([g]) => setV({ ...v, grade_max: Number(g) })} />
            </label>
          </div>
        )}
        {climbing && (
          <fieldset className="wall-pick">
            <legend>Bloques del muro</legend>
            <p className="muted">{picked.length ? 'Solo estos bloques de la pared activa:' : 'Sin elegir: vale cualquiera de la pared activa en ese rango de grado.'}</p>
            {picked.length > 0 && (
              <div className="chips">
                {picked.map((p) => (
                  <button key={p.id} type="button" aria-label={`Quitar ${p.name}`}
                    onClick={() => setV({ ...v, problem_ids: v.problem_ids.filter((x) => x !== p.id) })}>{p.name} · {FONT_GRADES[p.grade]} ×</button>
                ))}
              </div>
            )}
            {wall && wall.length > v.problem_ids.length && (
              <MenuSelect label="Añadir bloque del muro" text="Añadir bloque del muro" chosen={[]}
                options={wall.filter((w) => !v.problem_ids.includes(w.id)).map((w) => ({ value: w.id, label: `${w.name} · ${FONT_GRADES[w.grade]}` }))}
                onChange={([id]) => id && setV({ ...v, problem_ids: [...v.problem_ids, id] })} />
            )}
          </fieldset>
        )}
        <label>Notas<textarea rows={2} maxLength={1000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></label>
        <p className="muted">{prescriptionText({ ...v, load_kg: load === 'kg' ? v.load_kg : null, load_pct: load === 'pct' ? v.load_pct : null }) || 'Sin prescripción'}</p>
        <button type="submit" disabled={load === 'pct' && (!v.test_exercise_id || v.load_pct == null)}>Guardar</button>
        <button type="button" className="link" onClick={onCancel}>Cancelar</button>
      </form>
    </Sheet>
  )
}
