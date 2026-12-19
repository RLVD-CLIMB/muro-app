import { Link } from 'react-router'

/** El único botón de volver: arriba a la izquierda, con el nombre de a dónde se vuelve. */
export function BackLink({ to, label, name }: { to: string; label: string; name?: string }) {
  return <Link className="back-nav" to={to} aria-label={name}><span aria-hidden="true">‹</span> {label}</Link>
}
