// Tamaño de la app que elige cada persona, guardado en su dispositivo.
// Cambia la letra raíz: todo lo medido en rem (texto, botones, tarjetas) crece o encoge a la vez.

/** Pasos desde Normal (0): dos más pequeños y dos más grandes. */
export const TEXT_STEPS = { '-2': ['Muy pequeño', 87.5], '-1': ['Pequeño', 93.75], 0: ['Normal', 100], 1: ['Grande', 112.5], 2: ['Muy grande', 125] } as const
export type TextStep = -2 | -1 | 0 | 1 | 2

const KEY = 'tamano'

export function savedTextStep(): TextStep {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isInteger(n) && n >= -2 && n <= 2 ? (n as TextStep) : 0
  } catch {
    return 0 // navegación privada sin almacenamiento
  }
}

export function applyTextStep(step: TextStep) {
  document.documentElement.style.fontSize = step === 0 ? '' : `${TEXT_STEPS[step][1]}%`
}

export function setTextStep(step: TextStep) {
  applyTextStep(step)
  try { localStorage.setItem(KEY, String(step)) } catch { /* se aplica, pero no se recuerda */ }
}
