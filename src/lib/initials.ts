/** Las letras del perfil: las del apodo y, si no hay, las del nombre y apellido */
export function profileInitials(p: { display_name: string; first_name?: string | null; last_name?: string | null; nickname?: string | null }): string {
  if (p.nickname?.trim()) return initials(p.nickname)
  const full = [p.first_name, p.last_name].map((x) => x?.trim()).filter(Boolean).join(' ')
  return initials(full || p.display_name)
}

/** Dos letras para el círculo del perfil: nombre y apellido, o las dos primeras de un mote. */
export function initials(name: string): string {
  // Sin signos delante: «Iker (prueba)» es IP, no I(
  const words = name.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, '')).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length > 1
    ? [Array.from(words[0]!)[0]!, Array.from(words[words.length - 1]!)[0]!]
    : Array.from(words[0]!).slice(0, 2)
  return letters.join('').toLocaleUpperCase('es')
}
