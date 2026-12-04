import { GRADE_OPTIONS } from '../lib/grades.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'

/** La marca de un ejercicio: un grado del menú o un número (kg, segundos, reps). El valor va como texto; '' = sin marca. */
export function MarkInput({ label, measure, value, onChange }: { label: string; measure: string; value: string; onChange: (v: string) => void }) {
  return measure === 'grado'
    ? <MenuSelect label={label} chosen={value === '' ? [] : [value]} options={GRADE_OPTIONS} onChange={([g]) => onChange(g ?? '')} />
    // numeric(6,1) en la base; negativo = asistencia en kg
    : <input aria-label={label} type="number" inputMode="decimal" step="0.5" min={-999} max={9999} value={value} onChange={(e) => onChange(e.target.value)} />
}
