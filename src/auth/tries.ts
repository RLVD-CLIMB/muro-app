/** Intentos fallidos: 5 por hora y se avisa desde el tercero. */
const MAX = 5
const HOUR = 3_600_000
const KEY = 'intentos-entrar'

export const BLOCKED_MESSAGE = 'Demasiados intentos. Vuelve a probar dentro de una hora.'

export function triesMessage(left: number): string | null {
  if (left > MAX - 3) return null
  if (left <= 0) return BLOCKED_MESSAGE
  return `${left === 1 ? 'Te queda 1 intento' : `Te quedan ${left} intentos`} antes de un bloqueo de una hora.`
}

// shortcut: el bloqueo al entrar vive en este navegador y no frena a un atacante; el de servidor (hook de contraseñas) pide el plan Teams de Supabase
type Tries = Record<string, { n: number; since: number }>
const read = (): Tries => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Tries } catch { return {} } }
const id = (email: string) => email.trim().toLowerCase()
const recent = (email: string, now: number) => { const t = read()[id(email)]; return t && now - t.since < HOUR ? t : null }

export const loginBlocked = (email: string, now = Date.now()) => (recent(email, now)?.n ?? 0) >= MAX

/** Apunta un fallo y devuelve cuántos quedan. La hora cuenta desde el primero, y al quinto vuelve a empezar. */
export function loginFailed(email: string, now = Date.now()): number {
  const old = recent(email, now)
  const n = (old?.n ?? 0) + 1
  localStorage.setItem(KEY, JSON.stringify({ ...read(), [id(email)]: { n, since: !old || n >= MAX ? now : old.since } }))
  return MAX - n
}

export function clearTries(email: string): void {
  const all = read()
  delete all[id(email)]
  localStorage.setItem(KEY, JSON.stringify(all))
}
