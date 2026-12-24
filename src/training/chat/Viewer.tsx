import { useEffect, useRef, type ReactNode } from 'react'
import { useCloseWatcher } from '../../ui/useCloseWatcher.ts'

/** Pantalla completa sobre fondo oscuro: una foto, un vídeo o lo que se va a enviar. */
export function Viewer({ label, className, onClose, children }: { label: string; className?: string; onClose: () => void; children: ReactNode }) {
  useCloseWatcher(onClose)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current!.querySelector('button')!.focus({ preventScroll: true }) }, [])
  // También el gesto de volver, que manda un Escape a la ventana. Con una hoja encima, se cierra solo la hoja
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !box.current!.querySelector('.sheet')) onClose() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return <div ref={box} className={className ? `w-visor ${className}` : 'w-visor'} role="dialog" aria-modal="true" aria-label={label}>{children}</div>
}
