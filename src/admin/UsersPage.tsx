import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { deleteUser, listMembers, type Member } from '../data/members.ts'
import { Sheet } from '../ui/Sheet.tsx'

const date = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

export function UsersPage() {
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(
    () => listMembers().then(setMembers, () => setError('No se pudieron cargar los usuarios')),
    [],
  )
  useEffect(() => { reload() }, [reload])

  function close() {
    if (busy) return
    setRemoving(null)
    setError(null)
  }

  async function confirm(e: FormEvent) {
    e.preventDefault()
    if (!removing || busy || typed.trim() !== removing.name.trim()) return
    setBusy(true)
    setError(null)
    try {
      await deleteUser(removing.id)
      await reload()
      setRemoving(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el usuario')
    }
    setBusy(false)
  }

  return (
    <main className="narrow">
      <p><Link to="/admin">← Administración</Link></p>
      <h1>Usuarios</h1>
      {!members && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {error && !removing && <p role="alert" className="error">{error}</p>}
      {members && (
        <ul className="problem-list" aria-label="Usuarios">
          {members.map((m) => (
            <li key={m.id}>
              <div className="problem-item">
                <strong>{m.name}</strong> {m.isAdmin && <span className="badge">Administrador</span>}
                <span className="muted">Desde el {date(m.joinedAt)} · {m.problems} {m.problems === 1 ? 'bloque' : 'bloques'}</span>
              </div>
              {!m.isAdmin && (
                <button type="button" className="link danger" aria-label={`Eliminar a ${m.name}`}
                  onClick={() => { setTyped(''); setError(null); setRemoving(m) }}>Eliminar</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {removing && (
        <Sheet title={`Eliminar a «${removing.name}»`} onClose={close}>
          <form className="sheet-form" onSubmit={confirm}>
            <p>
              Se borra su cuenta para siempre, con sus repeticiones, carpetas y borradores. Sus bloques publicados
              pasan a tu nombre. Para volver tendría que registrarse otra vez con el código de invitación.
            </p>
            <label>
              Escribe su nombre
              <input autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={removing.name}
                value={typed} onChange={(e) => setTyped(e.target.value)} />
            </label>
            {error && <p role="alert" className="error">{error}</p>}
            <button type="submit" className="secondary danger" disabled={busy || typed.trim() !== removing.name.trim()}>
              Eliminar para siempre
            </button>
            <button type="button" className="link" disabled={busy} onClick={close}>Cancelar</button>
          </form>
        </Sheet>
      )}
    </main>
  )
}
