import { useEffect, useRef } from 'react'

/** Lo último antes de que una pantalla se vaya sin pasar por sus botones: con el gesto de volver no hay otro aviso. */
export function useLeaving(save: () => void) {
  const latest = useRef(save)
  useEffect(() => { latest.current = save })
  useEffect(() => () => latest.current(), [])
}
