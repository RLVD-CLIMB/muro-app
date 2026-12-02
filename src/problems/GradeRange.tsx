import { FONT_GRADES } from '../lib/grades.ts'

const LAST = FONT_GRADES.length - 1

type Props = {
  /** Índice del grado mínimo; sin él, desde el primero */
  min: number | undefined
  /** Índice del grado máximo; sin él, hasta el último */
  max: number | undefined
  onChange: (patch: { gradeMin: number | undefined; gradeMax: number | undefined }) => void
}

/** Deslizador de dos puntas para elegir de qué grado a qué grado. Las puntas no se cruzan. */
export function GradeRange({ min, max, onChange }: Props) {
  // Con una dirección rara (mínimo mayor que máximo) se enseña el rango ya corregido
  const hi = max ?? LAST
  const lo = Math.min(min ?? 0, hi)
  const emit = (a: number, b: number) => onChange({ gradeMin: a <= 0 ? undefined : a, gradeMax: b >= LAST ? undefined : b })
  const pct = (v: number) => `${(v / LAST) * 100}%`

  return (
    <div className="grade-range">
      <span className="grade-end">{FONT_GRADES[lo]}</span>
      <div className="dual" style={{ '--lo': pct(lo), '--hi': pct(hi) } as React.CSSProperties}>
        <input type="range" aria-label="Grado mínimo" min={0} max={LAST} step={1} value={lo} aria-valuetext={FONT_GRADES[lo]}
          onChange={(e) => emit(Math.min(Number(e.target.value), hi), hi)} />
        <input type="range" aria-label="Grado máximo" min={0} max={LAST} step={1} value={hi} aria-valuetext={FONT_GRADES[hi]}
          onChange={(e) => emit(lo, Math.max(Number(e.target.value), lo))} />
      </div>
      <span className="grade-end">{FONT_GRADES[hi]}</span>
    </div>
  )
}
