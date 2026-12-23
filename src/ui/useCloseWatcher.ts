import { useEffect, useRef } from 'react'

type Watcher = { onclose: (() => void) | null; destroy: () => void }

/** Android: el «atrás» (botón o gesto) cierra lo que hay abierto en vez de salir de la pantalla */
export function useCloseWatcher(onClose: () => void, open = true) {
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    const Ctor = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher
    if (!Ctor || !open) return
    const w = new Ctor()
    w.onclose = () => close.current()
    return () => w.destroy()
  }, [open])
}
