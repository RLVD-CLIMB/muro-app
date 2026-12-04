/** 1 = flash; 10 = «10 o más» */
export const MAX_ATTEMPTS = 10

/** «Flash», «4 intentos», «10+ intentos»; '' si no se apuntaron */
export function attemptsLabel(n: number | null): string {
  if (!n) return ''
  if (n === 1) return 'Flash'
  return `${n >= MAX_ATTEMPTS ? `${MAX_ATTEMPTS}+` : n} intentos`
}
