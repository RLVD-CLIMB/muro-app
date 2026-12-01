import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  onClose: () => void
  children: ReactNode
}

/** Arrastre hacia abajo (px) a partir del cual la hoja se cierra. */
const CLOSE_PX = 80

/** Ventana flotante que sube desde abajo (estilo hoja de iOS). Se cierra con Escape, tocando fuera o arrastrándola. */
export function Sheet({ title, onClose, children }: Props) {
  const titleId = useId()
  const sheet = useRef<HTMLDivElement>(null)
  const from = useRef<number | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // Mientras está abierta, la página de detrás no se mueve. Si todo cabe, el dedo es solo para arrastrar
  useEffect(() => {
    const el = sheet.current!
    el.style.touchAction = el.scrollHeight > el.clientHeight ? 'pan-y' : 'none'
  })

  function move(dy: number) {
    sheet.current!.style.transform = dy > 0 ? `translate3d(0, ${dy}px, 0)` : ''
  }
  function onPointerDown(e: React.PointerEvent) {
    // En campos y botones el dedo es para ellos; si la hoja está desplazada, para desplazarla
    const busy = (e.target as Element).closest('input, select, textarea, button, a, label') || sheet.current!.scrollTop > 0
    from.current = busy ? null : e.clientY
  }
  function onPointerMove(e: React.PointerEvent) {
    if (from.current !== null) move(e.clientY - from.current)
  }
  function end(e: React.PointerEvent, cancelled = false) {
    if (from.current === null) return
    const dy = e.clientY - from.current
    from.current = null
    move(0)
    if (!cancelled && dy >= CLOSE_PX) onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={sheet} className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}>
        <div className="sheet-grabber" aria-hidden="true" />
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  )
}
