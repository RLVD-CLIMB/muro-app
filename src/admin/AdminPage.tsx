import { TabBar } from '../ui/TabBar.tsx'
import { Link } from 'react-router'

const FOLDERS = [
  { to: '/admin/paredes', name: 'Paredes', what: 'Crear, publicar, activar y borrar paredes' },
  { to: '/admin/usuarios', name: 'Usuarios', what: 'Ver los miembros y eliminar cuentas' },
  { to: '/admin/insignias', name: 'Insignias', what: 'Crear insignias nuevas para el grupo' },
]

/** La portada de Administración: una carpeta por cada cosa que se gestiona. */
export function AdminPage() {
  return (
    <main className="narrow">
      <p><Link to="/">← Volver al muro</Link></p>
      <h1>Administración</h1>
      <ul className="problem-list" aria-label="Carpetas de administración">
        {FOLDERS.map((f) => (
          <li key={f.to}>
            <Link className="problem-item admin-folder" to={f.to}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.500 5H9l2 2.500h8.500A1.5 1.5 0 0 1 21 9v8.500a1.5 1.5 0 0 1-1.500 1.500h-15A1.5 1.5 0 0 1 3 17.500Z" /></svg>
              <span><strong>{f.name}</strong><span className="muted">{f.what}</span></span>
            </Link>
          </li>
        ))}
      </ul>
      <TabBar />
    </main>
  )
}
