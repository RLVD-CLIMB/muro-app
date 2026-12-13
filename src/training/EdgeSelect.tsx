import { EDGES } from '../lib/onboarding.ts'

/** El canto (mm) del colgado: obligatorio, así que no hay opción por defecto salvo la última usada. */
export function EdgeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label>Canto (mm)
      <select aria-label="Canto (mm)" required value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Elige el canto</option>
        {EDGES.map((m) => <option key={m} value={m}>{m} mm</option>)}
      </select>
    </label>
  )
}
