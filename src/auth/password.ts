export const PASSWORD_HINT = 'Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo.'

// Los mismos símbolos que acepta Supabase en sus requisitos de contraseña
const SYMBOL = /[!@#$%^&*()_+\-=[\]{};':"\\|<>?,./`~]/

/** Las mismas reglas, para marcarlas según se escribe */
export const PASSWORD_RULES: [string, (p: string) => boolean][] = [
  ['8 caracteres o más', (p) => p.length >= 8],
  ['Una mayúscula', (p) => /[A-Z]/.test(p)],
  ['Una minúscula', (p) => /[a-z]/.test(p)],
  ['Un número', (p) => /\d/.test(p)],
  ['Un símbolo', (p) => SYMBOL.test(p)],
]

/** Qué le falta a la contraseña según las reglas del proyecto; null si cumple. */
export function passwordProblem(password: string): string | null {
  const missing = [
    password.length < 8 && '8 caracteres como mínimo',
    !/[a-z]/.test(password) && 'una minúscula',
    !/[A-Z]/.test(password) && 'una mayúscula',
    !/\d/.test(password) && 'un número',
    !SYMBOL.test(password) && 'un símbolo (por ejemplo ! o #)',
  ].filter(Boolean)
  return missing.length === 0 ? null : `A la contraseña le falta: ${missing.join(', ')}.`
}

/** Si el error de Supabase es por contraseña débil, el aviso para enseñar; si no, null. */
export function weakPasswordMessage(error: { code?: string; message?: string } | null): string | null {
  return error && (error.code === 'weak_password' || /password.*(weak|should|at least|character)/i.test(error.message ?? ''))
    ? `Esa contraseña no cumple los requisitos. ${PASSWORD_HINT}`
    : null
}
