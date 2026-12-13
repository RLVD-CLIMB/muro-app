import { useEffect, useState } from 'react'
import { listExerciseLogs, listExercises, saveExerciseLog, type Exercise, type ExerciseLog } from '../data/training.ts'
import { markText, progressSeries, shortDate } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { MarkInput } from './MarkInput.tsx'
import { EdgeSelect } from './EdgeSelect.tsx'
import { isHang } from '../lib/marks.ts'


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
            <text className="value" x={x(i)} y={y(p.value) - 8} textAnchor="middle">{markText(exercise.measure, p.value)}</text>
          </g>
        ))}
        <text x={x(0)} y={H - 4} textAnchor="start">{shortDate(series[0]!.date)}</text>
        {series.length > 1 && <text x={x(series.length - 1)} y={H - 4} textAnchor="end">{shortDate(last.date)}</text>}
      </svg>
      <figcaption className="muted">
        Última: {markText(exercise.measure, last.value)} ({shortDate(last.date)}) · mejor: {markText(exercise.measure, Math.max(...values))}
      </figcaption>
    </figure>
  )
}

/** Apuntar una marca suelta, p. ej. un test máximo que no estaba en ninguna sesión. */
function AddMark({ exercise, today, onSaved }: { exercise: Exercise; today: string; onSaved: () => void }) {
  const [value, setValue] = useState('')
  const [edge, setEdge] = useState('')
  const hang = isHang(exercise)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save() {
    setBusy(true)
    setError(null)
    try {
      await saveExerciseLog({ session_log_id: null, session_exercise_id: null, exercise_id: exercise.id, date: today, value: Number(value), rpe: null, note: '', ...(hang ? { edge_mm: Number(edge) } : {}) })
      setValue('')
      onSaved()
    } catch {
      setError('No se pudo guardar la marca')
    }
    setBusy(false)
  }
  return (
    <div className="row-buttons add-mark">
      {hang && <EdgeSelect value={edge} onChange={setEdge} />}
      <MarkInput label="Marca de hoy" measure={exercise.measure} value={value} onChange={setValue} />
      <button type="button" disabled={busy || value === '' || (hang && edge === '')} onClick={save}>Apuntar marca</button>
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

function Sparkline({ values }: { values: number[] }) {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const points = (values.length === 1 ? [values[0]!, values[0]!] : values)
    .map((v, i, all) => `${(i * 300) / (all.length - 1)},${hi === lo ? 27 : 50 - ((v - lo) * 46) / (hi - lo)}`)
  return <svg className="spark" viewBox="0 0 300 54" preserveAspectRatio="none" aria-hidden="true"><polyline points={points.join(' ')} /></svg>
}

/** Cada marca con su evolución, los tests primero. Sin `onSaved` (el entrenador) no se apunta nada. */
export function Marks({ logs, exercises, today, onSaved }: {
  logs: ExerciseLog[]; exercises: Exercise[]; today: string; onSaved?: () => void
}) {
  const [open, setOpen] = useState<Exercise | null>(null)
  const [picking, setPicking] = useState(false)
  const marked = exercises.map((x) => ({ x, series: progressSeries(logs, x.id) })).filter((m) => m.series.length > 0)
    .sort((a, b) => Number(b.x.is_test) - Number(a.x.is_test))

  return (
    <section aria-label="Marcas">
      {marked.length === 0 && <p className="muted">Cuando se apunten marcas, aparecerán aquí.</p>}
      <ul className="mark-list" aria-label="Marcas apuntadas">
        {marked.map(({ x, series }) => (
          <li key={x.id}>
            <button type="button" className="mark-card" onClick={() => setOpen(x)}>
              <span><b>{x.name}</b><small>{`Empezaste en ${markText(x.measure, series[0]!.value)}`}</small></span>
              <strong>{markText(x.measure, series.at(-1)!.value)}</strong>
              <Sparkline values={series.map((p) => p.value)} />
            </button>
          </li>
        ))}
      </ul>
      {onSaved && <button type="button" className="ghost" onClick={() => setPicking(true)}>+ Apuntar un test</button>}
      {picking && (
        <Sheet title="Apuntar un test" onClose={() => setPicking(false)}>
          <ul className="rows" aria-label="Tests máximos">
            {exercises.filter((x) => x.is_test).map((x) => (
              <li key={x.id}><button type="button" className="row" onClick={() => { setPicking(false); setOpen(x) }}><b>{x.name}</b></button></li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => setPicking(false)}>Cancelar</button>
        </Sheet>
      )}
      {open && (
        <ExerciseSheet exercise={open} onClose={() => setOpen(null)}>
          <MarkChart exercise={open} series={progressSeries(logs, open.id)} />
          {open.is_test && onSaved && <AddMark exercise={open} today={today} onSaved={onSaved} />}
        </ExerciseSheet>
      )}
    </section>
  )
}
