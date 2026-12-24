import { useLayoutEffect, type RefObject } from 'react'

// El último toque en un botón. Safari no le da el foco, así que hay que apuntarlo
let tapped: { el: HTMLElement; x: number; y: number; at: number } | null = null
document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest?.<HTMLElement>('button, a, [role="button"]')
  if (!el) return
  const r = el.getBoundingClientRect()
  tapped = { el, x: r.left + r.width / 2, y: r.top + r.height / 2, at: Date.now() }
}, true)

/** El botón que se acaba de tocar: el que ha abierto lo que se está abriendo */
export const justTapped = () => (tapped && Date.now() - tapped.at <= 1000 ? tapped : null)

/** Para una ventana que se abre encima: al cerrarse, el foco vuelve a donde estaba. Si no, el lector de pantalla pierde el sitio. */
export function useFocusBack(overlay: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const now = document.activeElement
    const focused = now instanceof HTMLElement && now !== document.body && !overlay.current!.contains(now) ? now : null
    const button = justTapped()?.el
    // Al pasar de una hoja a otra, el botón tocado se ha ido con la primera
    const from = button?.isConnected && !overlay.current!.contains(button) ? button : focused ?? tapped?.el
    return () => { if (from?.isConnected) from.focus({ preventScroll: true }) }
  }, [overlay])
}
