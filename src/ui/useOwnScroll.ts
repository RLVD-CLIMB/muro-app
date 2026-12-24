import { useLayoutEffect } from 'react'

/** Para otra pantalla sobre la misma dirección: empieza por arriba y, al volver, deja la de antes donde estaba. */
export function useOwnScroll() {
  useLayoutEffect(() => {
    const page = document.documentElement
    const y = page.scrollTop
    page.scrollTop = 0
    return () => { requestAnimationFrame(() => { page.scrollTop = y }) }
  }, [])
}
