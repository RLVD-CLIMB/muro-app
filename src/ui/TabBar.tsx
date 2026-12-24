import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router'

const ICONS = {
  comunidad: 'M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6',
  muro: 'M3 20 10 6l4 7 2-3 5 10Z',
  crear: 'M12 8v8M8 12h8M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18Z',
  // Mancuerna
  entreno: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
}

function Badge({ n }: { n?: number }) {
  return n ? <span className="badge-count" aria-label={`${n} sin leer`}>{n > 9 ? '9+' : n}</span> : null
}

function Tab({ to, icon, label, end = true, badge }: { to: string; icon: keyof typeof ICONS; label: string; end?: boolean; badge?: number }) {
  return (
    <NavLink to={to} end={end}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg>
      {label}
      <Badge n={badge} />
    </NavLink>
  )
}

/** Barra de pestañas. `bloques` permite conservar el bloque actual y los filtros. */
export function TabBar({ bloques = '/' }: { bloques?: string }) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    let alive = true
    // Se carga aparte: la barra sale en toda la app y el aviso no es imprescindible
    import('../data/chat.ts').then((m) => m.listUnread()).then((l) => { if (alive) setUnread(l.length) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return (
    <nav className="tab-bar" aria-label="Secciones">
      <Tab to={bloques} icon="muro" label="Bloques" />
      <Tab to="/bloques/nuevo" icon="crear" label="Crear" />
      <Tab to="/comunidad" icon="comunidad" label="Comunidad" />
      {/* Sigue marcada dentro de sus planes y clientes */}
      <Tab to="/entreno" icon="entreno" label="Entreno" end={false} badge={unread} />
    </nav>
  )
}

const SECTION_ICONS: Record<string, string> = {
  hoy: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3',
  plan: 'M4 6h16v14H4ZM4 10h16M9 3v5M15 3v5',
  marcas: 'M4 4v16h16M7 15l4-5 3 3 5-6',
  entrenador: 'M4 5h16v11H9l-5 4Z',
  mensajes: 'M4 5h16v11H9l-5 4Z',
  clientes: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 1 0 0 7M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5a3 3 0 0 1 0 6M17 14c2.5.5 4 2.8 4 6',
  planes: 'M5 4h14v16H5ZM9 9h6M9 13h6M9 17h3',
  resumen: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3',
  biblioteca: ICONS.entreno,
}

/** La barra dentro de Entreno: sus apartados, y «Muro» para volver al resto de la app. */
export function TrainingBar({ items, current, onChange, badges }: {
  items: [string, string][]; current: string; onChange: (id: string) => void; badges?: Record<string, number>
}) {
  return (
    <nav className="tab-bar training-bar" aria-label="Apartados de Entreno">
      <Link to="/" className="back-wall"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Muro</Link>
      <div role="tablist" style={{ flexGrow: items.length }}>
        {items.map(([id, label]) => (
          <button key={id} type="button" role="tab" data-guia={id} aria-selected={current === id} aria-current={current === id ? 'page' : undefined} onClick={() => onChange(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SECTION_ICONS[id]} /></svg>
            {label}
            <Badge n={badges?.[id]} />
          </button>
        ))}
      </div>
    </nav>
  )
}
