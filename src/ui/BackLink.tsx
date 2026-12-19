import { Link } from 'react-router'

/** El único botón de volver: arriba a la izquierda, con el nombre de a dónde se vuelve. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return <Link className="back-nav" to={to}><span aria-hidden="true">‹</span> {label}</Link>
}
