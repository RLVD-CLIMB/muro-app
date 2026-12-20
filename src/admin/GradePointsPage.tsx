import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useState, type FormEvent } from 'react'
import { listGradePoints, saveGradePoints } from '../data/gradePoints.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { DEFAULT_POINTS, pointsFor } from '../lib/league.ts'
import { TabBar } from '../ui/TabBar.tsx'

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)
const asText = (table: Readonly<Record<number, number>>) => FONT_GRADES.map((_, g) => String(pointsFor(g, table)))

/** Administración → Puntos de la liga: cuánto suma cada bloque en la liga según su grado. */
export function GradePointsPage() {
  const [values, setValues] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listGradePoints().then((t) => setValues(asText(t))).catch((e) => setError(message(e, 'No se pudieron leer los puntos')))
  }, [])

  async function save(e: FormEvent) {
    e.preventDefault()
    setNotice(null)
    const nums = values!.map(Number)
    if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 1000)) return setError('Cada valor debe ser un número entero entre 0 y 1000')
    setError(null)
    setBusy(true)
    try {
      await saveGradePoints(Object.fromEntries(nums.map((n, g) => [g, n])))
      setNotice('Guardado')
    } catch (err) {
      setError(message(err, 'No se pudieron guardar los puntos'))
    }
    setBusy(false)
  }

  return (
    <main className="narrow">
      <div className="nav-top"><BackLink to="/admin" label="Administración" /></div>
      <h1>Puntos de la liga</h1>
      <p className="muted">Cada bloque distinto que alguien hace en el mes suma estos puntos, según su grado.</p>
      {!values && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {values && (
        <form onSubmit={save} noValidate>
          <ul className="grade-points">
            {FONT_GRADES.map((label, g) => (
              <li key={label}>
                <label htmlFor={`puntos-${g}`}>{label}</label>
                <input id={`puntos-${g}`} aria-label={`Puntos de ${label}`} type="number" inputMode="numeric" min={0} max={1000}
                  value={values[g]} onChange={(e) => { setValues(values.map((v, i) => (i === g ? e.target.value : v))); setNotice(null) }} />
                <span className="muted">pts</span>
              </li>
            ))}
          </ul>
          {error && <p role="alert" className="error">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          <div className="sheet-actions">
            <button type="button" className="secondary" onClick={() => { setValues(asText(DEFAULT_POINTS)); setNotice(null) }}>Restablecer</button>
            <button type="submit" disabled={busy}>Guardar</button>
          </div>
        </form>
      )}
      {!values && error && <p role="alert" className="error">{error}</p>}
      <TabBar />
    </main>
  )
}
