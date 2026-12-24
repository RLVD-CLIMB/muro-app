import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'

/**
 * Una pantalla que se abre dentro de otra sin cambiar la dirección: va al historial, para que
 * «atrás» (el gesto del móvil) la cierre en vez de salir de la pestaña.
 */
export function useBackable(key: string) {
  const location = useLocation()
  const navigate = useNavigate()
  const read = (at: typeof location) => (at.state ?? {}) as Record<string, string | undefined>
  // Quien cierra después de guardar no puede fiarse de lo que había al empezar: el gesto pudo cerrarla antes
  const now = useRef(location)
  useEffect(() => { now.current = location })
  const set = (value: string | null) => {
    const state = read(now.current)
    if (value) void navigate(now.current, { state: { ...state, [key]: value }, replace: Boolean(state[key]) })
    else if (state[key]) void navigate(-1)
  }
  return [read(location)[key] ?? null, set] as const
}
