import { useLocation, useNavigate } from 'react-router'

/**
 * Una pantalla que se abre dentro de otra sin cambiar la dirección: va al historial, para que
 * «atrás» (el gesto del móvil) la cierre en vez de salir de la pestaña.
 */
export function useBackable(key: string) {
  const location = useLocation()
  const navigate = useNavigate()
  const state = (location.state ?? {}) as Record<string, string | undefined>
  const set = (value: string | null) => {
    if (value) void navigate(location, { state: { ...state, [key]: value }, replace: Boolean(state[key]) })
    else if (state[key]) void navigate(-1)
  }
  return [state[key] ?? null, set] as const
}
