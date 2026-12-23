import { useState } from 'react'

const written = (v: number | null) => (v == null ? '' : String(Math.abs(v) === 0 ? 0 : v).replace('.', ',').replace('-', '−'))
/** Lo escrito, con coma o punto; undefined si aún no es un número. */
const read = (s: string): number | null | undefined => {
  if (!s.trim()) return null
  const n = Number(s.replace(',', '.').replace('−', '-'))
  return Number.isFinite(n) ? n : undefined
}
/** Lo que ocupa el número, para que quede centrado con su unidad. */
const width = (s: string) => `${Math.max(1, s.replace(/[,.]/g, '').length) + (/[,.]/.test(s) ? 0.45 : 0.1)}ch`

type Props = {
  /** Qué es, debajo del número. `name`: para quien no lo ve, si lo de debajo cambia. */
  label: string; name?: string; onStep: (dir: 1 | -1) => void; className?: string
} & ({ text: string } | { value: number | null; empty: string; prefix?: string; unit?: string; onType: (v: number | null) => void })

/** Un número grande con − y +. Con `value`, también se puede escribir tocándolo. */
export function Stepper({ label, name = label, onStep, className = '', ...p }: Props) {
  const [typing, setTyping] = useState<string | null>(null) // lo que se está escribiendo, tal cual
  const shown = 'text' in p ? '' : typing ?? written(p.value)
  return (
    <div className={`stepper ${className}`} role="group" aria-label={name}>
      <button type="button" aria-label={`Menos ${name}`} onClick={() => { setTyping(null); onStep(-1) }}>−</button>
      <output>
        {'text' in p ? p.text : (
          <label>{p.value != null && p.prefix}
            <input type="text" inputMode="decimal" autoComplete="off" aria-label={name} value={shown} placeholder={p.empty}
              style={{ width: shown ? width(shown) : `${p.empty.length}ch` }}
              onFocus={(e) => e.target.select()} onBlur={() => setTyping(null)}
              onChange={(e) => {
                setTyping(e.target.value)
                const v = read(e.target.value)
                if (v !== undefined) p.onType(v)
              }} />{p.value != null && p.unit && `\u00a0${p.unit}`}</label>
        )}
        <small>{label}</small>
      </output>
      <button type="button" aria-label={`Más ${name}`} onClick={() => { setTyping(null); onStep(1) }}>+</button>
    </div>
  )
}
