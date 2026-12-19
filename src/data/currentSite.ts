/**
 * El sitio que se está mirando.
 * shortcut: se recuerda en este dispositivo; si hace falta que viaje entre dispositivos, pasarlo a profiles.
 */
const KEY = 'sitio-actual'

export function getCurrentSite(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null }
}
export function setCurrentSite(id: string) {
  try { localStorage.setItem(KEY, id) } catch { /* sin almacenamiento, el de la pared activa */ }
}

/** Las paredes del sitio actual; si no tiene ninguna a la vista, las del sitio de la primera activa */
export function siteWalls<T extends { site_id: string; is_active: boolean }>(walls: T[]): T[] {
  const wanted = getCurrentSite()
  const site = walls.some((w) => w.site_id === wanted) ? wanted : (walls.find((w) => w.is_active) ?? walls[0])?.site_id
  return walls.filter((w) => w.site_id === site)
}
