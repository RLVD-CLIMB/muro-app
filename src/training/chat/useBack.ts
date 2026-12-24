import { useLocation, useNavigate } from 'react-router'

/** Vuelve a la pantalla de antes; si se ha entrado directamente (un enlace), a `fallback`. */
export function useBack(): (fallback: string) => void {
  const navigate = useNavigate()
  const { key } = useLocation()
  return (fallback) => { void (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1)) }
}
