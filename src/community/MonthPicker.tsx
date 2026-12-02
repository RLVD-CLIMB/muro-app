import { useState } from 'react'
import { Sheet } from '../ui/Sheet.tsx'

type Props = {
  month: string
  current: string
  /** Los meses que se pueden ver, de más reciente a más antiguo (el primero es el mes en que estamos) */
  months: string[]
  onChange: (month: string) => void
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const monthOf = (m: string, opts: Intl.DateTimeFormatOptions) => new Date(`${m}-15T12:00:00`).toLocaleDateString('es-ES', opts)
/** «Diciembre», o «Diciembre 2025» si no es del año en curso */
export const monthLabel = (m: string, current: string) => cap(monthOf(m, { month: 'long' })) + (m.slice(0, 4) === current.slice(0, 4) ? '' : ` ${m.slice(0, 4)}`)

/** Elegir el mes del ranking sin flechas: el actual, el anterior, u otro de una lista. */
export function MonthPicker({ month, current, months, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const previous = months[1]!
  const older = month !== current && month !== previous
  return (
    <>
      <div className="seg" role="group" aria-label="Mes del ranking">
        <button type="button" aria-pressed={month === current} onClick={() => onChange(current)}>{monthLabel(current, current)}</button>
        <button type="button" aria-pressed={month === previous} onClick={() => onChange(previous)}>{monthLabel(previous, current)}</button>
        <button type="button" aria-pressed={older} onClick={() => setOpen(true)}>{older ? monthLabel(month, current) : 'Otros meses'}</button>
      </div>
      {open && (
        <Sheet title="Elegir mes" onClose={() => setOpen(false)}>
          <ul className="pick-list" role="listbox" aria-label="Meses">
            {months.map((m) => (
              <li key={m} role="option" aria-selected={m === month}>
                <button type="button" onClick={() => { onChange(m); setOpen(false) }}>
                  <span>{cap(monthOf(m, { month: 'long', year: 'numeric' }))}</span>
                  {m === month && <span aria-hidden="true" className="tick">✓</span>}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  )
}
