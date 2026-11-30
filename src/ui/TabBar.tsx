import { NavLink } from 'react-router'

const ICONS = {
  muro: 'M3 20 10 6l4 7 2-3 5 10Z',
  bloques: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  crear: 'M12 8v8M8 12h8M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18Z',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 4-6 8-6s8 2 8 6',
}

function Tab({ to, icon, label }: { to: string; icon: keyof typeof ICONS; label: string }) {
  return (
    <NavLink to={to} end>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg>
      {label}
    </NavLink>
  )
}

/** Barra de pestañas. `muro` y `bloques` permiten conservar el bloque actual y los filtros. */
export function TabBar({ muro = '/', bloques = '/bloques' }: { muro?: string; bloques?: string }) {
  return (
    <nav className="tab-bar" aria-label="Secciones">
      <Tab to={muro} icon="muro" label="Muro" />
      <Tab to={bloques} icon="bloques" label="Bloques" />
      <Tab to="/bloques/nuevo" icon="crear" label="Crear" />
      <Tab to="/perfil" icon="perfil" label="Perfil" />
    </nav>
  )
}
