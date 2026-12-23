export const HOLD_ROLES = ['start', 'hand', 'foot', 'top'] as const

export type HoldRole = (typeof HOLD_ROLES)[number]

export type RoleStyle = {
  color: string
  strokeWidth: number
  /** Patrón de `stroke-dasharray` (px de pantalla): corto, para que un pie de 8 px tenga al menos cinco rayas. */
  dash?: string
}

/** Línea fina y simple para no tapar las presas pequeñas; el rol se ve por el color (el pie, además, discontinuo). */
export const ROLE_STYLE: Record<HoldRole, RoleStyle> = {
  start: { color: '#22c55e', strokeWidth: 2 },
  hand: { color: '#3b82f6', strokeWidth: 2 },
  foot: { color: '#eab308', strokeWidth: 2, dash: '2.4 2' },
  top: { color: '#ef4444', strokeWidth: 2 },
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
