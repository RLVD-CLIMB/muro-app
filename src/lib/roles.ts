export const HOLD_ROLES = ['start', 'hand', 'foot', 'top'] as const

export type HoldRole = (typeof HOLD_ROLES)[number]

export type RoleStyle = {
  color: string
  strokeWidth: number
  /** Patrón de `stroke-dasharray` para trazo discontinuo. */
  dash?: string
  /** Doble contorno separado 3 px. */
  double?: boolean
}

/** Cada rol se distingue por color y además por forma del trazo. */
export const ROLE_STYLE: Record<HoldRole, RoleStyle> = {
  start: { color: '#22c55e', strokeWidth: 4 },
  hand: { color: '#3b82f6', strokeWidth: 3 },
  foot: { color: '#eab308', strokeWidth: 3, dash: '6 4' },
  top: { color: '#ef4444', strokeWidth: 3, double: true },
}

export const ROLE_LABEL: Record<HoldRole, string> = {
  start: 'Salida',
  hand: 'Mano',
  foot: 'Pie',
  top: 'Top',
}

const CYCLE: Record<HoldRole, HoldRole | null> = {
  hand: 'foot',
  foot: 'start',
  start: 'top',
  top: null,
}

/** Rol siguiente al tocar una presa: nada → mano → pie → salida → top → nada. */
export function nextRole(role: HoldRole | null): HoldRole | null {
  return role === null ? 'hand' : CYCLE[role]
}
