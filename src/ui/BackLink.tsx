import { Link } from 'react-router'
import { useUp } from './trail.ts'

/** El único botón de volver: arriba a la izquierda, con el nombre de a dónde se vuelve. Sin nombre a la vista (`label` vacío), solo la flecha. */
export function BackLink({ to, label, name, className = 'back-nav' }: { to: string; label: string; name?: string; className?: string }) {
  const up = useUp()
  return (
    <Link className={className} to={to} aria-label={name} onClick={(e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      up(to)
    }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{label}</Link>
  )
}
