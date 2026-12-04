import { useEffect, useState } from 'react'
import { listExerciseLogs, listExercises, saveExerciseLog, type Exercise, type ExerciseLog } from '../data/training.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { latestMark, progressSeries, shortDate } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'

const UNIT: Record<string, string> = { kg: ' kg', segundos: ' s', reps: ' reps' }
export const markText = (x: Exercise, v: number) => (x.measure === 'grado' ? FONT_GRADES[v] ?? String(v) : `${v}${UNIT[x.measure] ?? ''}`)

const W = 300
const H = 150
const PAD = 22

/** Línea de la mejor marca de cada día. */
export function MarkChart({ exercise, series }: { exercise: Exercise; series: { date: string; value: number }[] }) {
  if (series.length === 0) return <p className="muted">Aún no hay marcas de este ejercicio.</p>
  const values = series.map((p) => p.value)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const x = (i: number) => (series.length === 1 ? W / 2 : PAD + (i * (W - 2 * PAD)) / (series.length - 1))
  const y = (v: number) => (hi === lo ? H / 2 : PAD + ((hi - v) * (H - 2 * PAD)) / (hi - lo))
  const last = series.at(-1)!
  return (
    <figure className="mark-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Evolución de ${exercise.name}`}>
        <polyline points={series.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
        {series.map((p, i) => (
          <g key={p.date}>
            <circle cx={x(i)} cy={y(p.value)} r={4} />
            <text className="value" x={x(i)} y={y(p.value) - 8} textAnchor="middle">{markText(exercise, p.value)}</text>
          </g>
        ))}
        <text x={x(0)} y={H - 4} textAnchor="start">{shortDate(series[0]!.date)}</text>
        {series.length > 1 && <text x={x(series.length - 1)} y={H - 4} textAnchor="end">{shortDate(last.date)}</text>}
      </svg>
      <figcaption className="muted">
        Última: {markText(exercise, last.value)} ({shortDate(last.date)}) · mejor: {markText(exercise, Math.max(...values))}
      </figcaption>
    </figure>
  )
}

/** Apuntar una marca suelta, p. ej. un test máximo que no estaba en ninguna sesión. */
function AddMark({ exercise, today, onSaved }: { exercise: Exercise; today: string; onSaved: () => void }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save() {
    setBusy(true)
    setError(null)
    try {
      await saveExerciseLog({ session_log_id: null, session_exercise_id: null, exercise_id: exercise.id, date: today, value: Number(value), rpe: null, note: '' })
      setValue('')
      onSaved()
    } catch {
      setError('No se pudo guardar la marca')
    }
    setBusy(false)
  }
  return (
    <div className="row-buttons add-mark">
      {exercise.measure === 'grado'
        ? <MenuSelect label="Marca de hoy" chosen={value === '' ? [] : [value]} options={FONT_GRADES.map((g, k) => ({ value: String(k), label: g }))}
            onChange={([g]) => setValue(g ?? '')} />
        : <input aria-label="Marca de hoy" type="number" inputMode="decimal" step="0.5" value={value} onChange={(e) => setValue(e.target.value)} />}
      <button type="button" disabled={busy || value === ''} onClick={save}>Apuntar marca</button>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  )
}

/** Las marcas del propio entrenado, que puede apuntar tests sueltos. */
export function MyMarks({ clientId, today }: { clientId: string; today: string }) {
  const [data, setData] = useState<{ logs: ExerciseLog[]; exercises: Exercise[] }>()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([listExerciseLogs(clientId), listExercises()])
      .then(([logs, exercises]) => { if (alive) setData({ logs, exercises }) })
      .catch(() => { if (alive) setError('No se pudieron cargar tus marcas') })
    return () => { alive = false }
  }, [clientId])
  const reload = () => listExerciseLogs(clientId).then((logs) => setData((d) => d && { ...d, logs }))
    .catch(() => setError('No se pudieron cargar tus marcas'))

  if (error) return <p role="alert" className="error">{error}</p>
  if (!data) return <p className="muted" aria-busy="true">Cargando…</p>
  return <Marks logs={data.logs} exercises={data.exercises} today={today} onSaved={reload} />
}

/** Tests máximos y ejercicios con marcas, con su histórico. Sin `onSaved` (el entrenador) no se apunta nada. */
export function Marks({ logs, exercises, today, onSaved }: {
  logs: ExerciseLog[]; exercises: Exercise[]; today: string; onSaved?: () => void
}) {
  const [open, setOpen] = useState<Exercise | null>(null)
  const logged = new Set(logs.map((l) => l.exercise_id))
  const tests = exercises.filter((x) => x.is_test)
  const others = exercises.filter((x) => !x.is_test && logged.has(x.id))

  const row = (x: Exercise) => {
    const m = latestMark(logs, x.id)
    return (
      <li key={x.id}>
        <button type="button" className="link" onClick={() => setOpen(x)}>{x.name}</button>
        <span className="muted">{m ? `${markText(x, m.value)} · ${shortDate(m.date)}` : 'Sin hacer'}</span>
      </li>
    )
  }

  return (
    <section aria-label="Marcas">
      <h2>Tests máximos</h2>
      <ul className="plain-list exercises" aria-label="Tests máximos">{tests.map(row)}</ul>
      <h2>Ejercicios</h2>
      {others.length === 0
        ? <p className="muted">Cuando se apunten marcas en las sesiones, aparecerán aquí.</p>
        : <ul className="plain-list exercises" aria-label="Ejercicios con marcas">{others.map(row)}</ul>}
      {open && (
        <ExerciseSheet exercise={open} onClose={() => setOpen(null)}>
          <MarkChart exercise={open} series={progressSeries(logs, open.id)} />
          {open.is_test && onSaved && <AddMark exercise={open} today={today} onSaved={onSaved} />}
        </ExerciseSheet>
      )}
    </section>
  )
}
