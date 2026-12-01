import { useState } from 'react'
import type { MyAscent } from '../data/ascents.ts'
import { gradeLabel } from '../lib/grades.ts'
import { gradeCounts, level, monthlyProgress, type Month } from '../lib/progress.ts'

const label = (g: number | null) => (g === null ? '–' : gradeLabel(Math.round(g)))
const monthName = (m: string, long = false) =>
  new Date(`${m}-15T12:00:00`).toLocaleDateString('es-ES', long ? { month: 'long', year: 'numeric' } : { month: 'short' })

const W = 340
const H = 180
const LEFT = 30
const BOTTOM = 20
const SERIES = [
  { key: 'max', name: 'Máximo', css: 'serie-1' },
  { key: 'top', name: 'Media top 5', css: 'serie-2' },
] as const

/** Dos líneas (máximo y media top 5) por mes, sobre la misma escala de grados. */
function Chart({ months }: { months: Month[] }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const values = months.flatMap((m) => [m.max, m.top]).filter((v): v is number => v !== null)
  const lo = Math.max(0, Math.floor(Math.min(...values)) - 1)
  const hi = Math.min(21, Math.ceil(Math.max(...values)) + 1)
  const x = (i: number) => LEFT + ((i + 0.5) * (W - LEFT)) / months.length
  const y = (g: number) => 8 + ((hi - g) * (H - BOTTOM - 8)) / Math.max(1, hi - lo)
  const step = Math.max(1, Math.ceil((hi - lo) / 5))
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const shown = months[chosen ?? months.length - 1]!

  return (
    <figure className="progress-chart">
      <figcaption className="legend">
        {SERIES.map((s) => <span key={s.key}><i className={s.css} aria-hidden="true" />{s.name}</span>)}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grado máximo y media top 5 de cada mes">
        {ticks.map((g) => (
          <g key={g}>
            <line className="grid" x1={LEFT} x2={W} y1={y(g)} y2={y(g)} />
            <text x={LEFT - 6} y={y(g) + 4} textAnchor="end">{gradeLabel(g)}</text>
          </g>
        ))}
        {months.map((m, i) => (
          // Con muchos meses, un nombre sí y otro no
          (months.length <= 7 || (months.length - 1 - i) % 2 === 0) && (
            <text key={m.month} x={x(i)} y={H - 4} textAnchor="middle">{monthName(m.month)}</text>
          )
        ))}
        {chosen !== null && <line className="cursor" x1={x(chosen)} x2={x(chosen)} y1={8} y2={H - BOTTOM} />}
        {SERIES.map((s) => {
          const points = months.flatMap((m, i) => (m[s.key] === null ? [] : [[x(i), y(m[s.key]!)] as const]))
          return (
            <g key={s.key} className={s.css}>
              <polyline points={points.map((p) => p.join(',')).join(' ')} />
              {points.map(([px, py]) => <circle key={px} cx={px} cy={py} r={4} />)}
            </g>
          )
        })}
        {/* Zona de toque: toda la columna del mes */}
        {months.map((m, i) => (
          <rect key={m.month} className="hit" x={x(i) - (W - LEFT) / months.length / 2} y={0}
            width={(W - LEFT) / months.length} height={H} onPointerEnter={() => setChosen(i)} onClick={() => setChosen(i)} />
        ))}
      </svg>
      <p className="muted" role="status">
        {monthName(shown.month, true)}: máximo {label(shown.max)} · media top 5 {label(shown.top)} · {shown.count}{' '}
        {shown.count === 1 ? 'bloque' : 'bloques'}
      </p>
      <details>
        <summary>Ver en tabla</summary>
        <table>
          <thead><tr><th>Mes</th><th>Máximo</th><th>Top 5</th><th>Bloques</th></tr></thead>
          <tbody>
            {[...months].reverse().map((m) => (
              <tr key={m.month}><td>{monthName(m.month, true)}</td><td>{label(m.max)}</td><td>{label(m.top)}</td><td>{m.count}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

/** El histórico de un escalador: nivel, progresión por meses y cuántos bloques de cada grado. */
export function Progress({ ascents, today = new Date().toISOString().slice(0, 10) }: { ascents: MyAscent[]; today?: string }) {
  if (!ascents.length) return <p className="muted">Cuando apuntes ascensiones, aquí verás tu progresión</p>
  const now = level(ascents, today)
  const months = monthlyProgress(ascents, today)
  const pyramid = gradeCounts(ascents)
  const most = Math.max(...pyramid.map((p) => p.count))

  return (
    <>
      <dl className="tiles">
        <div><dt>Nivel (90 días)</dt><dd>{label(now.current)}</dd></div>
        <div><dt>Máximo</dt><dd>{label(now.best)}</dd></div>
        <div><dt>Bloques</dt><dd>{now.problems}</dd></div>
      </dl>
      {months.some((m) => m.count) ? <Chart months={months} /> : <p className="muted">Sin ascensiones en el último año</p>}
      <h3>Bloques por grado</h3>
      <ul className="pyramid" aria-label="Bloques por grado">
        {pyramid.map((p) => (
          <li key={p.grade}>
            <span>{gradeLabel(p.grade)}</span>
            <i style={{ width: `${(p.count / most) * 100}%` }} aria-hidden="true" />
            <strong>{p.count}</strong>
          </li>
        ))}
      </ul>
    </>
  )
}
