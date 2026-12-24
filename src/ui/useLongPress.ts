import { useRef, type MouseEvent, type PointerEvent } from 'react'

const HOLD_MS = 450

/** Mantener pulsada una fila (o el botón derecho) abre sus opciones; el toque que viene detrás no la pulsa. Estilo: clase `pulsable`. */
export function useLongPress(open: () => void) {
  const hold = useRef<{ x: number; y: number; timer: number } | null>(null)
  const opened = useRef(false)
  const stop = () => { clearTimeout(hold.current?.timer); hold.current = null }
  return {
    onPointerDown(e: PointerEvent) {
      opened.current = false
      if (e.button) return
      stop()
      hold.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { hold.current = null; opened.current = true; open() }, HOLD_MS) }
    },
    onPointerMove(e: PointerEvent) { if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 9) stop() },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onClickCapture(e: MouseEvent) {
      if (!opened.current) return
      e.preventDefault()
      e.stopPropagation()
      opened.current = false
    },
    onContextMenu(e: MouseEvent) {
      e.preventDefault()
      stop()
      if (!opened.current) open()
    },
  }
}
