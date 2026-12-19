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

/** Las paredes del sitio actual. Sin elegir: el privado en el que has entrado antes que uno público, que lo ve cualquiera */
export function siteWalls<T extends { site_id: string; is_active: boolean; sites?: { is_private: boolean } | null }>(walls: T[]): T[] {
  const wanted = getCurrentSite()
  const site = walls.some((w) => w.site_id === wanted) ? wanted : (walls.find((w) => w.is_active && w.sites?.is_private) ?? walls.find((w) => w.is_active) ?? walls[0])?.site_id
  return walls.filter((w) => w.site_id === site)
}
