import type { Member } from '../data/members.ts'

/** Para buscar sin importar mayúsculas ni acentos */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const two = (n: number) => String(n).padStart(2, '0')

/** «28/05/26»: la fecha en números, para que ocupe poco */
export function shortDate(iso: string): string {
  const d = new Date(iso)
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`
}

/** El día de alta como AAAA-MM-DD, en la hora de quien mira */
export function joinedDay(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** ¿Encaja con lo escrito? Mira el nombre, nombre y apellido, y el apodo */
export function matchesSearch(m: Member, query: string): boolean {
  const q = plain(query.trim())
  if (!q) return true
  const full = [m.firstName, m.lastName].filter(Boolean).join(' ')
  return [m.name, m.firstName, m.lastName, full, m.nickname].some((text) => text && plain(text).includes(q))
}

/** ¿Se dio de alta dentro del rango? Los dos extremos (AAAA-MM-DD) se incluyen y cada uno es opcional. */
export function joinedBetween(m: Member, from: string, to: string): boolean {
  const day = joinedDay(m.joinedAt)
  return (!from || day >= from) && (!to || day <= to)
}
