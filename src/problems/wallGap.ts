/** Alto de la franja de arriba (px); el mismo que reserva el CSS. */
const HEADER_PX = 54
const MIN_GAP = 4

/**
 * Hueco bajo el muro (px): un cuarto del alto que sobra, a medio camino entre apoyarlo en la
 * ficha y centrarlo. Nunca a costa de la franja de arriba.
 */
export function wallGap(wall: { w: number; h: number }, boxW: number, boxH: number): number {
  if (!boxW || !boxH) return MIN_GAP
  const free = boxH - boxW * (wall.h / wall.w)
  return Math.max(MIN_GAP, Math.round(Math.min(free / 4, free - HEADER_PX)))
}
