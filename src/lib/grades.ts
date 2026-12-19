/** Escala Fontainebleau. En la base de datos se guarda el índice (0–21). */
export const FONT_GRADES = [
  '4', '4+', '5', '5+',
  '6A', '6A+', '6B', '6B+', '6C', '6C+',
  '7A', '7A+', '7B', '7B+', '7C', '7C+',
  '8A', '8A+', '8B', '8B+', '8C', '8C+',
] as const

export type FontGrade = (typeof FONT_GRADES)[number]

export function gradeLabel(index: number): FontGrade {
  const label = Number.isInteger(index) ? FONT_GRADES[index] : undefined
  if (label === undefined) {
    throw new RangeError(`Grado fuera de rango: ${index}`)
  }
  return label
}

/** Mediana de los grados propuestos; con un número par, la inferior. */
export function medianGrade(grades: readonly number[]): number | null {
  if (grades.length === 0) return null
  const sorted = [...grades].sort((a, b) => a - b)
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? null
}

/** Los grados como opciones de un menú: el valor es el índice. */
export const GRADE_OPTIONS = FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))

/** Para calentar: dos números de grado por debajo de tu nivel (a un 6A le tocan 4 y 4+) */
export function warmupRange(level: number): [number, number] {
  const number = Math.max(4, parseInt(gradeLabel(Math.round(level))) - 2)
  const found = FONT_GRADES.flatMap((g, i) => (parseInt(g) === number ? [i] : []))
  return [found[0]!, found[found.length - 1]!]
}
