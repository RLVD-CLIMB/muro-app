import { useEffect } from 'react'
import { useNavigate } from 'react-router'

/** El gesto tiene que empezar pegado al borde, para no pelearse con mover el muro. */
const EDGE_PX = 30
const MIN_PX = 70
/** Lo que se espera a ver si el navegador vuelve él solo antes de volver nosotros. */
const WAIT_MS = 250

/** «Atrás» deslizando desde el borde izquierdo, donde el navegador no lo haga ya. */
export function useSwipeBack() {
  const navigate = useNavigate()
  useEffect(() => {
    let start: { x: number; y: number } | null = null
    let pending: ReturnType<typeof setTimeout> | undefined
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0]
      start = e.touches.length === 1 && t && t.clientX <= EDGE_PX ? { x: t.clientX, y: t.clientY } : null
    }
    const onEnd = (e: TouchEvent) => {
      const t = e.changedTouches[0]
      if (!start || !t) return
      const dx = t.clientX - start.x
      const dy = Math.abs(t.clientY - start.y)
      start = null
      // Con cambios sin guardar no se sale deslizando
      if (dx >= MIN_PX && dy < dx / 2 && !document.querySelector('[data-sin-guardar]')) pending = setTimeout(() => navigate(-1), WAIT_MS)
    }
    // Safari y la app instalada ya traen su gesto: si ha actuado, no se repite
    const onPop = () => clearTimeout(pending)
    const onCancel = () => { start = null }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onCancel)
    window.addEventListener('popstate', onPop)
    return () => {
      clearTimeout(pending)
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onCancel)
      window.removeEventListener('popstate', onPop)
    }
  }, [navigate])
}
