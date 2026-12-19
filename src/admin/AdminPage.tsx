import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listVersions, wallDeletionSummary } from '../data/adminApi.ts'
import { listBadgeDefs } from '../data/badges.ts'
import { listMembers } from '../data/members.ts'
import { panelImageUrl } from '../data/wallsApi.ts'
import { loadInviteCode, rotateInviteCode } from '../data/profiles.ts'
import { TabBar } from '../ui/TabBar.tsx'

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

type Status = {
  wall?: { name: string; panels: number; problems: number | null; images: string[] } | null
  drafts?: number
  walls?: number
  members?: number
  badges?: number
  code?: string
}

/** La portada de Administración: el estado de un vistazo (pared actual, código) y una fila por cada cosa que se gestiona. */
export function AdminPage() {
  const [s, setS] = useState<Status>({})
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    // Cada dato se pide aparte: si uno falla, el resto se ve igual
    const patch = (p: Status) => setS((old) => ({ ...old, ...p }))
    listVersions().then(async (versions) => {
      const active = versions.find((v) => v.is_active)
      const problems = active ? await wallDeletionSummary(active.id).then((x) => x.problems, () => null) : null
      patch({
        wall: active ? { name: active.name, panels: active.panels.length, problems, images: active.panels.map(panelImageUrl) } : null,
        drafts: versions.filter((v) => !v.published_at).length,
        walls: versions.length,
      })
    }).catch(() => {})
    listMembers().then((m) => patch({ members: m.length })).catch(() => {})
    listBadgeDefs().then((b) => patch({ badges: b.length })).catch(() => {})
    loadInviteCode().then((code) => patch({ code })).catch(() => {})
  }, [])

  async function renew() {
    if (!window.confirm('¿Cambiar el código? El código actual dejará de valer para entrar.')) return
    try {
      const code = await rotateInviteCode()
      setS((old) => ({ ...old, code }))
      setNotice('Código cambiado')
    } catch {
      setNotice('No se pudo cambiar el código')
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(s.code!)
      setNotice('Código copiado')
    } catch {
      setNotice('No se pudo copiar: mantén pulsado el código para copiarlo')
    }
  }

  const rows = [
    { to: '/admin/paredes', name: 'Paredes', value: s.drafts ? count(s.drafts, 'borrador', 'borradores') : s.walls !== undefined ? count(s.walls, 'pared', 'paredes') : '' },
    { to: '/admin/usuarios', name: 'Usuarios', value: s.members !== undefined ? count(s.members, 'miembro', 'miembros') : '' },
    { to: '/admin/insignias', name: 'Insignias', value: s.badges !== undefined ? String(s.badges) : '' },
    { to: '/admin/puntos', name: 'Puntos de la liga', value: '' },
  ]

  return (
    <main className="narrow">
      <BackLink to="/perfil" label="Perfil" name="Volver al perfil" />
      <h1>Administración</h1>

      <section className={`card admin-status${s.wall?.images.length ? ' has-thumb' : ''}`} aria-labelledby="actual-titulo">
        <h2 id="actual-titulo" className="muted">Pared actual</h2>
        {s.wall === undefined ? null : s.wall ? (
          <>
            <p className="admin-big">{s.wall.name}</p>
            <p className="muted">
              {count(s.wall.panels, 'panel', 'paneles')}{s.wall.problems !== null && ` · ${count(s.wall.problems, 'bloque', 'bloques')}`}
            </p>
          </>
        ) : <p className="muted">No hay ninguna pared activa.</p>}
        <Link to="/admin/paredes">Cambiar pared</Link>
        {!!s.wall?.images.length && (
          <div className="admin-thumb" aria-hidden="true">
            {s.wall.images.map((src) => <img key={src} src={src} alt="" />)}
          </div>
        )}
      </section>

      <section className="card admin-status" aria-labelledby="codigo-titulo">
        <h2 id="codigo-titulo" className="muted">Código de invitación</h2>
        <div className="admin-code-row">
          {/* Tocar el código lo copia */}
          <button type="button" className="admin-big admin-code" aria-label="Copiar código" title="Toca para copiar" disabled={!s.code} onClick={copy}>
            {s.code ?? '—'}
          </button>
          <button type="button" className="link" aria-label="Renovar código" disabled={!s.code} onClick={renew}>Renovar</button>
        </div>
        {notice && <p role="status" className="muted">{notice}</p>}
      </section>

      <ul className="problem-list admin-rows" aria-label="Secciones de administración">
        {rows.map((r) => (
          <li key={r.to}>
            <Link className="problem-item admin-row" to={r.to}>
              <strong>{r.name}</strong>
              <span className="muted">{r.value}</span>
            </Link>
          </li>
        ))}
      </ul>
      <TabBar />
    </main>
  )
}
