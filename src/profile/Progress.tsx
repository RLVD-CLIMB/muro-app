import { useCallback, useState } from 'react'
import type { MyAscent } from '../data/ascents.ts'
import { gradeLabel } from '../lib/grades.ts'
import { gradeCounts, level, monthlyProgress, type Month } from '../lib/progress.ts'

const label = (g: number | null) => (g === null ? '–' : gradeLabel(Math.round(g)))
const monthName = (m: string, long = false) =>
  new Date(`${m}-15T12:00:00`).toLocaleDateString('es-ES', long ? { month: 'long', year: 'numeric' } : { month: 'short' })

const H = 190
const BOTTOM = 30
const TOP_PAD = 16
/** Ancho de cada mes: con muchos, la gráfica se desliza en horizontal */
const MONTH_W = 44
const PLOT_MIN = 296
const AXIS_W = 30
const SERIES = [
  { key: 'max', name: 'Máximo', css: 'serie-1', labelDy: -8 },
  { key: 'top', name: 'Media top 5', css: 'serie-2', labelDy: 15 },
] as const

type Show = 'all' | 'chart' | 'detail'

/** Dos líneas (máximo y media top 5) por mes, con su grado marcado, sobre la misma escala. */
function Chart({ months, show = 'all' }: { months: Month[]; show?: Show }) {
  const [chosen, setChosen] = useState<number | null>(null)
  // Al abrirse enseña lo más reciente
  const toEnd = useCallback((el: HTMLDivElement | null) => { if (el) el.scrollLeft = el.scrollWidth }, [])
  const values = months.flatMap((m) => [m.max, m.top]).filter((v): v is number => v !== null)
  const lo = Math.max(0, Math.floor(Math.min(...values)) - 1)
  const hi = Math.min(21, Math.ceil(Math.max(...values)) + 1)
  const width = Math.max(PLOT_MIN, months.length * MONTH_W)
  const column = width / months.length
  const x = (i: number) => (i + 0.5) * column
  const y = (g: number) => TOP_PAD + ((hi - g) * (H - BOTTOM - TOP_PAD)) / Math.max(1, hi - lo)
  const step = Math.max(1, Math.ceil((hi - lo) / 5))
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  // Por defecto, el último mes con algo: el actual puede estar vacío todavía
  const shown = chosen === null ? [...months].reverse().find((m) => m.count > 0)! : months[chosen]!

  return (
    <figure className="progress-chart">
      {show !== 'detail' && <>
      <figcaption className="legend">
        {SERIES.map((s) => <span key={s.key}><i className={s.css} aria-hidden="true" />{s.name}</span>)}
      </figcaption>
      <div className="plot">
        {/* El eje no se desliza */}
        <svg width={AXIS_W} height={H} aria-hidden="true">
          {ticks.map((g) => <text key={g} x={AXIS_W - 6} y={y(g) + 4} textAnchor="end">{gradeLabel(g)}</text>)}
        </svg>
        <div className="scroll" ref={toEnd}>
          <svg width={width} height={H} role="img" aria-label="Grado máximo y media top 5 de cada mes">
            {ticks.map((g) => <line key={g} className="grid" x1={0} x2={width} y1={y(g)} y2={y(g)} />)}
            {months.map((m, i) => (
              <g key={m.month}>
                <text x={x(i)} y={H - 16} textAnchor="middle">{monthName(m.month)}</text>
                {(i === 0 || m.month.endsWith('-01')) && <text x={x(i)} y={H - 4} textAnchor="middle">{m.month.slice(0, 4)}</text>}
              </g>
            ))}
            {chosen !== null && <line className="cursor" x1={x(chosen)} x2={x(chosen)} y1={TOP_PAD} y2={H - BOTTOM} />}
            {(() => {
              const pts = months.flatMap((m, i) => (m.max === null ? [] : [{ x: x(i), y: y(m.max) }]))
              return pts.length > 1 ? (
                <polygon className="area" points={`${pts[0]!.x},${H - BOTTOM} ${pts.map((q) => `${q.x},${q.y}`).join(' ')} ${pts[pts.length - 1]!.x},${H - BOTTOM}`} />
              ) : null
            })()}
            {SERIES.map((s) => {
              const points = months.flatMap((m, i) => (m[s.key] === null ? [] : [{ x: x(i), y: y(m[s.key]!), value: m[s.key]! }]))
              return (
                <g key={s.key} className={s.css}>
                  <polyline points={points.map((p) => `${p.x},${p.y}`).join(' ')} />
                  {points.map((p) => (
                    <g key={p.x}>
                      <circle cx={p.x} cy={p.y} r={4} />
                      <text className={`value ${s.css}`} x={p.x} y={p.y + s.labelDy} textAnchor="middle">{label(p.value)}</text>
                    </g>
                  ))}
                </g>
              )
            })}
            {/* Zona de toque: toda la columna del mes */}
            {months.map((m, i) => (
              <rect key={m.month} className="hit" x={i * column} y={0} width={column} height={H}
                onPointerEnter={() => setChosen(i)} onClick={() => setChosen(i)} />
            ))}
          </svg>
        </div>
      </div>
      </>}
      {show !== 'chart' && <>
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
      </>}
    </figure>
  )
}

const PERIODS = [
  { months: 1, name: '1 mes' }, { months: 3, name: '3 meses' }, { months: 6, name: '6 meses' }, { months: 12, name: '1 año' },
] as const

/** La gráfica con su selector: solo se ofrece lo que es más corto que el histórico. */
function Timeline({ months, show }: { months: Month[]; show: Show }) {
  const shorter = PERIODS.filter((p) => p.months < months.length)
  // null = elegir solo: el último año si hay más, y si no todo
  const [chosen, setChosen] = useState<number | null>(null)
  const size = chosen ?? Math.min(12, months.length)
  const visible = months.slice(-size)

  return (
    <>
      {shorter.length > 0 && (
        <div className="chips periods" role="group" aria-label="Periodo">
          {[...shorter, { months: months.length, name: 'Todo' }].map((p) => (
            <button key={p.name} type="button" aria-pressed={size === p.months} onClick={() => setChosen(p.months)}>{p.name}</button>
          ))}
        </div>
      )}
      {visible.some((m) => m.count) ? <Chart key={size} months={visible} show={show} />
        : <p className="muted">Sin ascensiones en este periodo</p>}
    </>
  )
}

/** El histórico de un escalador: nivel, progresión por meses y cuántos bloques de cada grado. */
export function Progress({ ascents, today = new Date().toISOString().slice(0, 10), part = 'all' }: { ascents: MyAscent[]; today?: string; part?: 'all' | 'main' | 'detail' }) {
  if (!ascents.length) return <p className="muted">Cuando apuntes ascensiones, aquí verás tu progresión</p>
  const now = level(ascents, today)
  const months = monthlyProgress(ascents, today)
  const pyramid = gradeCounts(ascents)
  const most = Math.max(...pyramid.map((p) => p.count))

  const bars = (
    <ul className="pyramid" aria-label="Bloques por grado">
      {pyramid.map((p) => (
        <li key={p.grade}>
          <span>{gradeLabel(p.grade)}</span>
          <i style={{ width: `${(p.count / most) * 100}%` }} aria-hidden="true" />
          <strong>{p.count}</strong>
        </li>
      ))}
    </ul>
  )
  const tiles = (
    <dl className="tiles">
      <div><dt>Nivel (90 días)</dt><dd>{label(now.current)}</dd></div>
      <div><dt>Máximo</dt><dd>{label(now.best)}</dd></div>
      <div><dt>Bloques</dt><dd>{now.problems}</dd></div>
    </dl>
  )

  if (part === 'main') {
    return (
      <section className="card">
        <h2>Grados que has hecho <small>{now.problems} {now.problems === 1 ? 'bloque' : 'bloques'}</small></h2>
        {bars}
        {months.length < 3 && <p className="muted">La gráfica por meses aparece cuando lleves tres meses.</p>}
      </section>
    )
  }
  if (part === 'detail') {
    return (
      <>
        {tiles}
        {months.length >= 3 ? <div className="chart-box"><Timeline months={months} show="all" /></div>
          : <p className="muted">La gráfica por meses aparece cuando lleves tres meses.</p>}
      </>
    )
  }
  return (
    <>
      {tiles}
      <div className="chart-box"><Timeline months={months} show="all" /></div>
      <h3>Bloques por grado</h3>
      {bars}
    </>
  )
}
