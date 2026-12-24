import { useEffect, useRef } from 'react'
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch'
import { useFocusBack } from './useFocusBack.ts'

const FILL = { width: '100%', height: '100%' }

/** Una foto a pantalla completa, para mirarla de cerca pellizcando */
export function PhotoZoom({ src, label, onClose }: { src: string; label: string; onClose: () => void }) {
  const zoom = useRef<HTMLDivElement>(null)
  useFocusBack(zoom)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div ref={zoom} className="foto-zoom" role="dialog" aria-modal="true" aria-label={label}>
      <TransformWrapper maxScale={8} doubleClick={{ mode: 'zoomIn', step: 1 }}>
        <TransformComponent wrapperStyle={FILL} contentStyle={FILL}><img src={src} alt={label} /></TransformComponent>
      </TransformWrapper>
      <button type="button" className="icon-btn" aria-label="Cerrar" autoFocus onClick={onClose}><span aria-hidden="true">×</span></button>
    </div>
  )
}
