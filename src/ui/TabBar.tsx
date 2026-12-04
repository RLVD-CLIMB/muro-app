import { NavLink } from 'react-router'

const ICONS = {
  comunidad: 'M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6',
  muro: 'M3 20 10 6l4 7 2-3 5 10Z',
  crear: 'M12 8v8M8 12h8M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18Z',
  // Mancuerna
  entreno: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
}

function Tab({ to, icon, label, end = true }: { to: string; icon: keyof typeof ICONS; label: string; end?: boolean }) {
  return (
    <NavLink to={to} end={end}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg>
      {label}
    </NavLink>
  )
}

/** Barra de pestañas. `bloques` permite conservar el bloque actual y los filtros. */
export function TabBar({ bloques = '/' }: { bloques?: string }) {
  return (
    <nav className="tab-bar" aria-label="Secciones">
      <Tab to={bloques} icon="muro" label="Bloques" />
      <Tab to="/bloques/nuevo" icon="crear" label="Crear" />
      <Tab to="/comunidad" icon="comunidad" label="Comunidad" />
      {/* Sigue marcada dentro de sus planes y clientes */}
      <Tab to="/entreno" icon="entreno" label="Entreno" end={false} />
    </nav>
  )
}
