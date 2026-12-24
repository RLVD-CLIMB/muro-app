import { useState } from 'react'
import { Link } from 'react-router'
import type { MyAscent } from '../data/ascents.ts'
import { gradeLabel } from '../lib/grades.ts'
import { MAX_ATTEMPTS } from '../lib/attempts.ts'
import { BoltIcon } from '../ui/BoltIcon.tsx'
import { GradeRange } from '../problems/GradeRange.tsx'
import { filterAscents, totals, type AscentFilter } from './ascentFilter.ts'

/** «2026-11-30» → «30/11/26», sin pasar por Date para que no cambie de día */
const shortDate = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y!.slice(2)}` }

/** Mis ascensiones en tabla (fecha, bloque, estrellas y grado), con filtros de fecha y grado y el total de lo que se ve. */
export function AscentTable({ rows }: { rows: MyAscent[] }) {
  const [filter, setFilter] = useState<AscentFilter>({})
  const shown = filterAscents(rows, filter)
  const sum = totals(shown)
  const filtered = Object.values(filter).some((v) => v !== undefined && v !== '')
  const set = (patch: AscentFilter) => setFilter({ ...filter, ...patch })

  return (
    <div className="ascents">
      <div className="ascent-filters" role="group" aria-label="Filtros de ascensiones">
        <label>Desde
          <input type="date" value={filter.from ?? ''} max={filter.to} onChange={(e) => set({ from: e.target.value || undefined })} />
        </label>
        <label>Hasta
          <input type="date" value={filter.to ?? ''} min={filter.from} onChange={(e) => set({ to: e.target.value || undefined })} />
        </label>
        <div className="grade-filter">
          <span>Grado</span>
          <GradeRange min={filter.gradeMin} max={filter.gradeMax} onChange={set} />
        </div>
        {filtered && <button type="button" className="link" onClick={() => setFilter({})}>Quitar filtros</button>}
      </div>
      <dl className="ascent-total" aria-label="Total con los filtros puestos">
        <div><dt>Ascensiones</dt><dd>{sum.count}</dd></div>
        <div><dt>Bloques distintos</dt><dd>{sum.blocks}</dd></div>
        <div><dt>Estrellas de media</dt><dd>{sum.stars === null ? '–' : `★ ${sum.stars.toFixed(1)}`}</dd></div>
      </dl>
      {shown.length === 0 ? <p className="muted">Ninguna ascensión con esos filtros</p> : (
        <div className="table-scroll">
          <table className="ascent-table" aria-label="Mis ascensiones">
            <thead><tr><th scope="col">Fecha</th><th scope="col">Bloque</th><th scope="col">Estrellas</th><th scope="col">Grado</th><th scope="col">Intentos</th></tr></thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <td>{shortDate(a.climbedOn)}</td>
                  <td>{a.problemName ? <Link to={`/bloques/${a.problemId}`}>{a.problemName}</Link> : <span className="muted">Bloque de una pared privada</span>}</td>
                  <td>★ {a.stars}</td>
                  <td>{gradeLabel(a.grade)}</td>
                  <td>{!a.attempts ? '–' : a.attempts === 1 ? <><BoltIcon />Flash</> : a.attempts >= MAX_ATTEMPTS ? `${MAX_ATTEMPTS}+` : a.attempts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
