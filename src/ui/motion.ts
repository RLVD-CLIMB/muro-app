// Movimiento de la app: muelles, dirección al cambiar de pantalla y salida de las hojas.

/** Un muelle como los de iOS, muestreado para CSS. `damping` 1 = sin rebote. */
function spring(damping: number, ms: number, response: number): string {
  const w = (2 * Math.PI) / response
  const at = (t: number) => {
    if (damping >= 1) return 1 - (1 + w * t) * Math.exp(-w * t)
    const d = w * Math.sqrt(1 - damping * damping)
    return 1 - Math.exp(-damping * w * t) * (Math.cos(d * t) + ((damping * w) / d) * Math.sin(d * t))
  }
  const points = Array.from({ length: 31 }, (_, i) => (i === 30 ? 1 : at((i / 30) * (ms / 1000))).toFixed(4))
  return `linear(${points.join(',')})`
}
const SOFT = spring(1, 480, 0.36)
const LIVELY = spring(0.8, 560, 0.36)
document.documentElement.style.setProperty('--spring', SOFT)
document.documentElement.style.setProperty('--spring-vivo', LIVELY)

export const calm = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
const easing = () => (CSS.supports?.('transition-timing-function', SOFT) ? SOFT : 'cubic-bezier(0.32, 0.72, 0, 1)')

export type Nav = 'push' | 'pop' | 'tab' | 'zoom-in' | 'zoom-out' | null
const TABS = ['/', '/bloques/nuevo', '/comunidad', '/entreno']
const isBlock = (p: string) => /^\/bloques\/(?!nuevo)[^/]+$/.test(p)
const depth = (p: string) => (p.startsWith('/autor/') ? 3 : TABS.includes(p) ? 0 : p.startsWith('/admin') ? 1 + p.split('/').length - 1 : p.split('/').length - 1)

/** Una conversación va en la dirección como un apartado (`?tab=`, `?ver=`), pero se abre como una pantalla */
export function placeOf({ pathname, search }: { pathname: string; search: string }): string {
  const q = new URLSearchParams(search)
  if (q.get('ver') === 'chat') return `${pathname}/chat`
  return pathname === '/entreno' && q.get('tab') === 'entrenador' ? `/entreno/chat${q.has('con') ? '/con' : ''}` : pathname
}

/** Qué movimiento toca: entrar, volver, cambiar de pestaña o abrir un bloque desde su muro */
export function direction(from: string, to: string): Nav {
  if (from === to) return null // solo cambian los filtros o el bloque
  if (from === '/' && isBlock(to)) return 'zoom-in'
  if (isBlock(from) && to === '/') return 'zoom-out'
  const a = depth(from), b = depth(to)
  return a === 0 && b === 0 ? 'tab' : b < a ? 'pop' : 'push'
}

/** Al desmontar una hoja, su copia termina de irse: así se cierra igual con la X, tocando fuera, con Escape o al guardar */
export function leave(backdrop: HTMLElement) {
  const sheet = backdrop.querySelector<HTMLElement>('.sheet')!
  if (typeof sheet.animate !== 'function' || calm() || sheet.getBoundingClientRect().top >= innerHeight - 4) return
  const ghost = backdrop.cloneNode(true) as HTMLElement
  const scroll = sheet.scrollTop
  // cloneNode no copia lo dibujado: la figura 3D se repinta y se calca en la copia
  const drawn = backdrop.querySelectorAll('canvas')
  ghost.querySelectorAll('canvas').forEach((c, i) => {
    drawn[i]!.dispatchEvent(new Event('copia'))
    c.getContext('2d')?.drawImage(drawn[i]!, 0, 0)
  })
  const parent = backdrop.parentElement!
  queueMicrotask(() => {
    if (backdrop.isConnected || !parent.isConnected) return
    ghost.inert = true
    ghost.setAttribute('aria-hidden', 'true')
    ghost.style.pointerEvents = 'none'
    parent.append(ghost)
    const el = ghost.querySelector<HTMLElement>('.sheet')!
    el.removeAttribute('role')
    el.style.animation = 'none'
    el.scrollTop = scroll
    const back = el.style.transformOrigin
    ghost.style.animation = 'none'
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: back ? 0 : 60, fill: 'forwards', easing: 'ease-out' })
    const out = el.animate(back ? [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.35 }, { transform: 'scale(0.2)', opacity: 0 }]
      : [{ transform: el.style.transform || 'none' }, { transform: 'translate3d(0, 100%, 0)' }], { duration: 380, easing: easing(), fill: 'forwards' })
    out.onfinish = () => ghost.remove()
  })
}

/** Al pasar de bloque, el texto entra desde el lado al que se va */
export function stepIn(d: 1 | -1) {
  if (calm()) return
  requestAnimationFrame(() => {
    for (const el of document.querySelectorAll('.pcard .grade, .pcard .problem-title, .pcard .k-txt')) {
      el.animate?.([{ transform: `translate3d(${d * 36}px, 0, 0)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: easing() })
    }
  })
}

/** La pastilla de lo elegido se desliza desde donde estaba en vez de saltar */
export function slidePill(from: DOMRect, now: HTMLElement | null) {
  if (!now || calm() || typeof now.animate !== 'function') return
  const to = now.getBoundingClientRect()
  now.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }], { duration: 420, easing: easing(), pseudoElement: '::before' })
}
export const currentTab = () => document.querySelector<HTMLElement>('.tab-bar [aria-current="page"]')

document.addEventListener('click', (e) => {
  const group = (e.target as Element).closest?.('.seg, .tab-bar [role="tablist"]')
  const chosen = () => group!.querySelector<HTMLElement>('[aria-pressed="true"], [aria-current="page"]')
  const old = group && chosen()
  if (!old) return
  const from = old.getBoundingClientRect()
  setTimeout(() => { const now = chosen(); if (now !== old) slidePill(from, now) }, 0)
}, true)
