const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** «Diciembre», o «Diciembre 2025» si no es del año en curso */
export const monthLabel = (m: string, current: string) =>
  cap(new Date(`${m}-15T12:00:00`).toLocaleDateString('es-ES', { month: 'long' })) + (m.slice(0, 4) === current.slice(0, 4) ? '' : ` ${m.slice(0, 4)}`)
