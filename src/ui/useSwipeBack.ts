import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** El gesto tiene que empezar pegado al borde, para no pelearse con mover el muro. */
export const EDGE_PX = 30
const MIN_PX = 70
/** Lo que se espera a ver si el navegador vuelve él solo antes de volver nosotros. */
const WAIT_MS = 250

/** Bloques y Crear: aquí arrastrar es para el muro, no para volver. */
const NO_BACK = ['/', '/bloques/nuevo']

/** Una hoja abierta, la guía, la sesión de entreno, o una foto o un menú del chat: «atrás» la cierra o pregunta, en vez de salir de la pantalla. */
const OPEN_SHEET = '.sheet:not(.mudanza), .guia, .session-run, .w-visor, .w-capa'

type Watcher = { onclose: (() => void) | null; destroy: () => void }

/** Anula el gesto del propio móvil, hasta donde deja la web. */
function blockBack() {
  // iPhone: cancelar el toque que empieza en el borde; los botones se dejan, o no se podrían pulsar
  const onStart = (e: TouchEvent) => {
    const t = e.touches[0]
    if (t && t.clientX <= EDGE_PX && !(e.target as Element).closest?.('a, button, input, select, textarea')) e.preventDefault()
  }
  window.addEventListener('touchstart', onStart, { passive: false })
  // Android: CloseWatcher se queda con el «atrás» (gesto o botón). Solo si hay a dónde volver,
  // para que en la primera pantalla siga sirviendo para salir de la app
  const Ctor = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher
  let watcher: Watcher | undefined
  const arm = () => { watcher = new Ctor!(); watcher.onclose = arm }
  if (Ctor && (window.history.state as { idx?: number } | null)?.idx) arm()
  return () => {
    window.removeEventListener('touchstart', onStart)
    watcher?.destroy()
  }
}

/** «Atrás» deslizando desde el borde izquierdo, donde el navegador no lo haga ya. Menos en Bloques y Crear. */
export function useSwipeBack() {
  const navigate = useNavigate()
  const locked = NO_BACK.includes(useLocation().pathname)
  useEffect(() => {
    if (locked) return blockBack()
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
      if (dx < MIN_PX || dy >= dx / 2) return
      if (document.querySelector(OPEN_SHEET)) { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return }
      if (!document.querySelector('[data-sin-guardar]')) pending = setTimeout(() => navigate(-1), WAIT_MS)
    }
    // Safari y la app instalada ya traen su gesto: si ha actuado, no se repite
    const onPop = () => clearTimeout(pending)
    const onCancel = () => { start = null }
    // Con una hoja abierta el iPhone no debe volver por su cuenta: el gesto solo cierra la hoja
    const holdSheet = (e: TouchEvent) => {
      const t = e.touches[0]
      if (t && t.clientX <= EDGE_PX && document.querySelector(OPEN_SHEET) && !(e.target as Element).closest?.('a, button, input, select, textarea')) e.preventDefault()
    }
    window.addEventListener('touchstart', holdSheet, { passive: false })
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onCancel)
    window.addEventListener('popstate', onPop)
    return () => {
      clearTimeout(pending)
      window.removeEventListener('touchstart', holdSheet)
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onCancel)
      window.removeEventListener('popstate', onPop)
    }
  }, [navigate, locked])
}
