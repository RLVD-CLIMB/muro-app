import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { createGenericUser, deleteUser, listMembers, setAdmin, type Member } from '../data/members.ts'
import { Sheet } from '../ui/Sheet.tsx'

const date = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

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
    setError(null)
  }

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
      {!members && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {error && !removing && <p role="alert" className="error">{error}</p>}
      {members && (
        <ul className="problem-list" aria-label="Usuarios">
          {members.map((m) => (
            <li key={m.id}>
              <div className="problem-item">
                <strong>{m.name}</strong> {kind(m) && <span className="badge">{kind(m)}</span>}
                <span className="muted">Desde el {date(m.joinedAt)} · {m.problems} {m.problems === 1 ? 'bloque' : 'bloques'}</span>
                <div className="folder-actions">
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
    </main>
  )
}
