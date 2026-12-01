import { TabBar } from '../ui/TabBar.tsx'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { createGenericUser, deleteUser, listMembers, resetPassword, setAdmin, type Member } from '../data/members.ts'
import { MIN_PASSWORD } from '../auth/LoginPage.tsx'
import { Sheet } from '../ui/Sheet.tsx'

const date = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

/** Para buscar sin importar mayúsculas ni acentos */
const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const kind = (m: Member) => (m.isOwner ? 'Administrador principal' : m.isAdmin ? 'Administrador' : m.isGeneric ? 'Genérico' : null)

export function UsersPage() {
  const { profile } = useAuth()
  const owner = Boolean(profile?.is_owner)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [heir, setHeir] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [resetting, setResetting] = useState<Member | null>(null)
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(
    () => listMembers().then(setMembers, () => setError('No se pudieron cargar los usuarios')),
    [],
  )
  useEffect(() => { reload() }, [reload])

  /** Hace el cambio y vuelve a leer la lista. Devuelve si ha salido bien. */
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    let ok = true
    try {
      await action()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
      ok = false
    }
    setBusy(false)
    return ok
  }

  const generics = members?.filter((m) => m.isGeneric && m.id !== removing?.id) ?? []
  const needsHeir = Boolean(removing && removing.problems > 0)
  const chosen = generics.some((g) => g.id === heir) ? heir : generics[0]?.id ?? ''

  function close() {
    if (busy) return
    setRemoving(null)
    setResetting(null)
    setError(null)
  }

  async function confirmReset(e: FormEvent) {
    e.preventDefault()
    if (!resetting || busy) return
    if (password.length < MIN_PASSWORD) return setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`)
    const { id, name: who } = resetting
    if (await run(() => resetPassword(id, password))) {
      setResetting(null)
      setNotice(`Contraseña de ${who} cambiada. Díselo: entra con su correo y esa contraseña, y tendrá que poner otra.`)
    }
  }

  const visible = members?.filter((m) => plain(m.name).includes(plain(search.trim()))) ?? []
  /** El principal no se toca; a un administrador solo lo cambia el principal */
  const canReset = (m: Member) => !m.isGeneric && !m.isOwner && m.id !== profile?.id && (!m.isAdmin || owner)

  async function confirmRemove() {
    if (!removing || busy) return
    const { id } = removing
    if (await run(() => deleteUser(id, needsHeir ? chosen : null))) setRemoving(null)
  }

  function toggleAdmin(m: Member) {
    const question = m.isAdmin
      ? `¿Quitar el permiso de administrador a «${m.name}»?`
      : `¿Hacer administrador a «${m.name}»? Podrá gestionar paredes y usuarios, y borrar cualquier bloque.`
    if (window.confirm(question)) run(() => setAdmin(m.id, !m.isAdmin))
  }

  async function addGeneric(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    if (await run(() => createGenericUser(name))) setName('')
  }

  return (
    <main className="narrow">
      <p><Link to="/admin">← Administración</Link></p>
      <h1>Usuarios</h1>
      <form className="new-folder" onSubmit={addGeneric}>
        <input aria-label="Usuario genérico nuevo" placeholder="Usuario genérico nuevo" maxLength={40} value={name}
          onChange={(e) => setName(e.target.value)} />
        <button type="submit" disabled={busy}>Crear</button>
      </form>
      <p className="muted">Un usuario genérico es solo un nombre: nadie entra con él. Sirve para guardar los bloques de quien se va.</p>
      <input type="search" className="user-search" aria-label="Buscar por nombre" placeholder="Buscar por nombre"
        value={search} onChange={(e) => setSearch(e.target.value)} />
      {notice && <p role="status">{notice}</p>}
      {!members && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {error && !removing && !resetting && <p role="alert" className="error">{error}</p>}
      {members && visible.length === 0 && <p className="muted">Nadie con ese nombre</p>}
      {members && (
        <ul className="problem-list" aria-label="Usuarios">
          {visible.map((m) => (
            <li key={m.id}>
              <div className="problem-item">
                <strong>{m.name}</strong> {kind(m) && <span className="badge">{kind(m)}</span>}
                <span className="muted">Desde el {date(m.joinedAt)} · {m.problems} {m.problems === 1 ? 'bloque' : 'bloques'}</span>
                <div className="folder-actions">
                  {!m.isGeneric && (
                    <Link className="link" aria-label={`Ver progreso de ${m.name}`}
                      to={`/admin/usuarios/${m.id}?nombre=${encodeURIComponent(m.name)}`}>Progreso</Link>
                  )}
                  {canReset(m) && (
                    <button type="button" className="link" disabled={busy} aria-label={`Restablecer contraseña de ${m.name}`}
                      onClick={() => { setError(null); setNotice(null); setPassword(''); setResetting(m) }}>Contraseña</button>
                  )}
                  {owner && !m.isOwner && !m.isGeneric && (
                    <button type="button" className="link" disabled={busy}
                      aria-label={`${m.isAdmin ? 'Quitar' : 'Hacer'} administrador a ${m.name}`} onClick={() => toggleAdmin(m)}>
                      {m.isAdmin ? 'Quitar administrador' : 'Hacer administrador'}
                    </button>
                  )}
                  {!m.isAdmin && (
                    <button type="button" className="link danger" disabled={busy} aria-label={`Eliminar a ${m.name}`}
                      onClick={() => { setError(null); setHeir(''); setRemoving(m) }}>Eliminar</button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {resetting && (
        <Sheet title={`Contraseña provisional para «${resetting.name}»`} onClose={close}>
          <form className="sheet-form" onSubmit={confirmReset}>
            <p>Se cerrarán sus sesiones. Al entrar con esta contraseña tendrá que cambiarla.</p>
            <label>
              Contraseña provisional
              {/* A la vista: hay que dictársela */}
              <input type="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={72}
                value={password} onChange={(e) => { setPassword(e.target.value); setError(null) }} />
            </label>
            {error && <p role="alert" className="error">{error}</p>}
            <button type="submit" disabled={busy}>Aceptar</button>
            <button type="button" className="link" disabled={busy} onClick={close}>Cancelar</button>
          </form>
        </Sheet>
      )}

      {removing && (
        <Sheet title={`¿Eliminar a «${removing.name}»?`} onClose={close}>
          <p>
            {removing.isGeneric ? 'Se borra este usuario genérico.'
              : 'Se borra su cuenta para siempre, con sus ascensiones, carpetas y borradores.'}
            {needsHeir && ' Sus bloques publicados se quedan, a nombre de un usuario genérico.'}
          </p>
          {needsHeir && (generics.length ? (
            <label>
              Sus bloques pasan a
              <select value={chosen} onChange={(e) => setHeir(e.target.value)}>
                {generics.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          ) : <p className="error">Crea antes un usuario genérico que se quede sus bloques.</p>)}
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="secondary danger" disabled={busy || (needsHeir && !chosen)} onClick={confirmRemove}>Aceptar</button>
            <button type="button" className="link" disabled={busy} onClick={close}>Cancelar</button>
          </div>
        </Sheet>
      )}
      <TabBar />
    </main>
  )
}
