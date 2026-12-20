import { BackLink } from '../ui/BackLink.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listSubscriptions, setSubscription } from '../data/subscriptions.ts'
import { PLANS, planSummary, type Plan } from '../lib/plans.ts'
import { createGenericUser, deleteUser, listMembers, resetPassword, setAdmin, setTrainingRoles, type Member } from '../data/members.ts'
import { PASSWORD_HINT, passwordProblem } from '../auth/password.ts'
import { initials } from '../lib/initials.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { joinedBetween, matchesSearch, shortDate } from './userSearch.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'

const kind = (m: Member) => (m.isOwner ? 'Administrador principal' : m.isAdmin ? 'Administrador' : m.isGeneric ? 'Genérico' : m.isCoach ? 'Entrenador' : null)
const people = (n: number) => `${n} ${n === 1 ? 'usuario' : 'usuarios'}`

export function UsersPage() {
  const { profile } = useAuth()
  const owner = Boolean(profile?.is_owner)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** A quién se está a punto de eliminar (uno o varios) */
  const [removing, setRemoving] = useState<Member[]>([])
  const [acting, setActing] = useState<Member | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [heir, setHeir] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [filtering, setFiltering] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [resetting, setResetting] = useState<Member | null>(null)
  const [training, setTraining] = useState<Member | null>(null)
  const [password, setPassword] = useState('')
  const [plans, setPlans] = useState<Map<string, Plan[]>>(new Map())
  const [planning, setPlanning] = useState<Member | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(
    () => Promise.all([
      listMembers().then(setMembers),
      listSubscriptions().then(setPlans),
    ]).then(() => {}, () => setError('No se pudieron cargar los usuarios')),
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
      // Si se hicieron varios cambios y falló uno, lo ya hecho tiene que verse
      await reload()
    }
    setBusy(false)
    return ok
  }

  const removingIds = new Set(removing.map((m) => m.id))
  const generics = members?.filter((m) => m.isGeneric && !removingIds.has(m.id)) ?? []
  const needsHeir = removing.some((m) => m.problems > 0)
  const chosen = generics.some((g) => g.id === heir) ? heir : generics[0]?.id ?? ''
  const open = removing.length > 0

  function close() {
    if (busy) return
    setRemoving([])
    setResetting(null)
    setTraining(null)
    setPlanning(null)
    setActing(null)
    setError(null)
  }

  async function confirmReset(e: FormEvent) {
    e.preventDefault()
    if (!resetting || busy) return
    {
      const weak = passwordProblem(password)
      if (weak) return setError(`${weak} ${PASSWORD_HINT}`)
    }
    const { id, name: who } = resetting
    if (await run(() => resetPassword(id, password))) {
      setResetting(null)
      setNotice(`Contraseña de ${who} cambiada. Díselo: entra con su correo y esa contraseña, y tendrá que poner otra.`)
    }
  }

  const visible = members?.filter((m) => matchesSearch(m, search) && joinedBetween(m, from, to)) ?? []
  /** Solo el principal: con la contraseña provisional se entra en la cuenta de otro (los demás usan el email) */
  const canReset = (m: Member) => owner && !m.isGeneric && !m.isOwner && m.id !== profile?.id
  const canToggleAdmin = (m: Member) => owner && !m.isOwner && !m.isGeneric
  const canDelete = (m: Member) => !m.isAdmin

  async function confirmRemove() {
    if (!open || busy) return
    const list = removing
    const ok = await run(async () => {
      for (const m of list) await deleteUser(m.id, m.problems > 0 ? chosen : null)
    })
    if (ok) {
      setRemoving([])
      setSelected(new Set())
    }
  }

  function toggleAdmin(m: Member) {
    const question = m.isAdmin
      ? `¿Quitar el permiso de administrador a «${m.name}»?`
      : `¿Hacer administrador a «${m.name}»? Podrá gestionar paredes y usuarios, y borrar cualquier bloque.`
    setActing(null)
    if (window.confirm(question)) run(() => setAdmin(m.id, !m.isAdmin))
  }

  // ── En masa: se actúa sobre los seleccionados a los que se les puede hacer
  // Solo cuentan los que se ven: lo que quedó oculto por la búsqueda no se toca
  const chosenMembers = visible.filter((m) => selected.has(m.id))
  const toMake = chosenMembers.filter((m) => canToggleAdmin(m) && !m.isAdmin)
  const toUnmake = chosenMembers.filter((m) => canToggleAdmin(m) && m.isAdmin)
  const toDelete = chosenMembers.filter(canDelete)

  function bulkAdmin(list: Member[], value: boolean) {
    const question = value
      ? `¿Hacer administradores a ${people(list.length)}? Podrán gestionar paredes y usuarios, y borrar cualquier bloque.`
      : `¿Quitar el permiso de administrador a ${people(list.length)}?`
    if (!window.confirm(question)) return
    run(async () => { for (const m of list) await setAdmin(m.id, value) }).then((ok) => { if (ok) setSelected(new Set()) })
  }

  const toggle = (id: string) => setSelected((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const allVisible = visible.length > 0 && visible.every((m) => selected.has(m.id))

  async function addGeneric(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    if (await run(() => createGenericUser(name))) setName('')
  }

  return (
    <main className="narrow">
      <div className="nav-top"><BackLink to="/admin" label="Administración" /></div>
      <h1>Usuarios</h1>
      <div className="search-filter">
        <input type="search" className="user-search" aria-label="Buscar usuarios" placeholder="Nombre, apellido o usuario"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="button" className="secondary" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}>Filtrar{(from || to) && ' •'}</button>
      </div>
      {filtering && <div className="ascent-filters user-dates" role="group" aria-label="Fecha de alta">
        <label>Alta desde
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>Alta hasta
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        {(from || to) && <button type="button" className="link" onClick={() => { setFrom(''); setTo('') }}>Quitar fechas</button>}
      </div>}
      {notice && <p role="status">{notice}</p>}
      {!members && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {error && !open && !resetting && !planning && <p role="alert" className="error">{error}</p>}
      {members && visible.length === 0 && <p className="muted">Nadie con esos filtros</p>}
      {members && visible.length > 0 && <p className="muted">Toca a alguien para seleccionarlo.</p>}
      {members && visible.length > 0 && (
        <>
          <div className={`bulk-bar${chosenMembers.length ? ' on' : ''}`} role="toolbar" aria-label="Acciones en masa">
            <label className="check-row">
              <input type="checkbox" checked={allVisible}
                onChange={() => setSelected(allVisible ? new Set() : new Set(visible.map((m) => m.id)))} />
              <span>{chosenMembers.length ? `${people(chosenMembers.length)} ${chosenMembers.length === 1 ? 'seleccionado' : 'seleccionados'}` : 'Seleccionar todos'}</span>
            </label>
            {chosenMembers.length > 0 && (
              <div className="bulk-actions">
                {owner && <button type="button" className="secondary" disabled={busy || toMake.length === 0} onClick={() => bulkAdmin(toMake, true)}>Hacer administradores ({toMake.length})</button>}
                {owner && <button type="button" className="secondary" disabled={busy || toUnmake.length === 0} onClick={() => bulkAdmin(toUnmake, false)}>Quitar administradores ({toUnmake.length})</button>}
                <button type="button" className="secondary danger" disabled={busy || toDelete.length === 0}
                  onClick={() => { setError(null); setHeir(''); setRemoving(toDelete) }}>Eliminar ({toDelete.length})</button>
              </div>
            )}
          </div>
          <ul className="user-list" aria-label="Usuarios">
            {visible.map((m) => (
              <li key={m.id} className="user-row">
                <label className="user-pick">
                <input type="checkbox" className="sr-only" aria-label={`Seleccionar a ${m.name}`} checked={selected.has(m.id)} onChange={() => toggle(m.id)} />
                <span className="avatar" aria-hidden="true">{initials(m.name)}</span>
                <div className="user-main">
                  <strong>{m.name}</strong>
                  <span className="muted">{shortDate(m.joinedAt)} · {m.problems} {m.problems === 1 ? 'bloque' : 'bloques'}</span>
                  {kind(m) && <span className="badge">{kind(m)}</span>}
                  {!m.isGeneric && <span className="muted">{planSummary(plans.get(m.id) ?? [])}</span>}
                </div>
                </label>
                <button type="button" className="secondary acciones" disabled={busy} aria-label={`Acciones de ${m.name}`}
                  onClick={() => { setError(null); setNotice(null); setActing(m) }}>⋯</button>
              </li>
            ))}
          </ul>
        </>
      )}
      <details className="generic-new">
        <summary>Crear un usuario genérico</summary>
        <form className="new-folder" onSubmit={addGeneric}>
          <input aria-label="Usuario genérico nuevo" placeholder="Nombre" maxLength={40} value={name}
            onChange={(e) => setName(e.target.value)} />
          <button type="submit" disabled={busy}>Crear</button>
        </form>
        <p className="muted">Un usuario genérico es solo un nombre: nadie entra con él. Sirve para guardar los bloques de quien se va.</p>
      </details>

      {acting && (
        <Sheet title={`Acciones de «${acting.name}»`} onClose={close}>
          <div className="action-list">
            {!acting.isGeneric && (
              <Link className="button secondary" aria-label={`Ver progreso de ${acting.name}`}
                to={`/admin/usuarios/${acting.id}`}>Ver progreso</Link>
            )}
            {canReset(acting) && (
              <button type="button" className="secondary" aria-label={`Restablecer contraseña de ${acting.name}`}
                onClick={() => { setPassword(''); setResetting(acting); setActing(null) }}>Restablecer contraseña</button>
            )}
            {canToggleAdmin(acting) && (
              <button type="button" className="secondary" aria-label={`${acting.isAdmin ? 'Quitar' : 'Hacer'} administrador a ${acting.name}`}
                onClick={() => toggleAdmin(acting)}>{acting.isAdmin ? 'Quitar administrador' : 'Hacer administrador'}</button>
            )}
            {owner && !acting.isGeneric && (
              <button type="button" className="secondary" aria-label={`Suscripciones de ${acting.name}`}
                onClick={() => { setPlanning(acting); setActing(null) }}>Suscripciones</button>
            )}
            {!acting.isGeneric && (
              <button type="button" className="secondary" aria-label={`Entrenamiento de ${acting.name}`}
                onClick={() => { setTraining(acting); setActing(null) }}>Entrenamiento</button>
            )}
            {canDelete(acting) && (
              <button type="button" className="secondary danger" aria-label={`Eliminar a ${acting.name}`}
                onClick={() => { setHeir(''); setRemoving([acting]); setActing(null) }}>Eliminar</button>
            )}
            {acting.isAdmin && !canReset(acting) && !canToggleAdmin(acting) && <p className="muted">No hay más acciones disponibles para este administrador.</p>}
          </div>
          <div className="sheet-actions"><button type="button" className="link" onClick={close}>Cerrar</button></div>
        </Sheet>
      )}

      {training && (
        <Sheet title={`Entrenamiento de «${training.name}»`} onClose={close}>
          <label className="hide-row">
            <span>Entrenador</span>
            <button type="button" role="switch" className="switch" aria-checked={training.isCoach} aria-label={`Entrenador: ${training.name}`}
              disabled={busy} onClick={() => run(() => setTrainingRoles(training.id, !training.isCoach, training.isSelfCoached))
                .then((ok) => { if (ok) setTraining({ ...training, isCoach: !training.isCoach }) })} />
          </label>
          <label className="hide-row">
            <span>Autoentrenamiento</span>
            <button type="button" role="switch" className="switch" aria-checked={training.isSelfCoached} aria-label={`Autoentrenamiento: ${training.name}`}
              disabled={busy} onClick={() => run(() => setTrainingRoles(training.id, training.isCoach, !training.isSelfCoached))
                .then((ok) => { if (ok) setTraining({ ...training, isSelfCoached: !training.isSelfCoached }) })} />
          </label>
          <p className="muted">Entrenador: prepara planes y sigue a sus clientes. Autoentrenamiento: se hace sus propios planes.</p>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="link" disabled={busy} onClick={() => { setActing(training); setTraining(null) }}>Volver</button>
          </div>
        </Sheet>
      )}

      {planning && (
        <Sheet title={`Suscripciones de «${planning.name}»`} onClose={close}>
          {PLANS.map((p) => {
            const mine = plans.get(planning.id) ?? []
            const on = mine.includes(p.id)
            return (
              <label key={p.id} className="hide-row">
                <span>{p.name}<br /><small className="muted">{p.hint}</small></span>
                <button type="button" role="switch" className="switch" aria-checked={on} aria-label={`${p.name}: ${planning.name}`} disabled={busy}
                  onClick={() => run(() => setSubscription(planning.id, on ? mine.filter((x) => x !== p.id) : [...mine, p.id]))} />
              </label>
            )
          })}
          <p className="muted">Cualquiera de los tres últimos incluye la Básica. Sin ninguno, la cuenta queda en solo lectura.</p>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="link" disabled={busy} onClick={() => { setActing(planning); setPlanning(null) }}>Volver</button>
          </div>
        </Sheet>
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

      {open && (
        <Sheet title={removing.length === 1 ? `¿Eliminar a «${removing[0]!.name}»?` : `¿Eliminar a ${people(removing.length)}?`} onClose={close}>
          <p>
            {removing.every((m) => m.isGeneric) ? (removing.length === 1 ? 'Se borra este usuario genérico.' : 'Se borran estos usuarios genéricos.')
              : 'Se borra su cuenta para siempre, con sus ascensiones, carpetas y borradores.'}
            {needsHeir && ' Sus bloques publicados se quedan, a nombre de un usuario genérico.'}
          </p>
          {removing.length > 1 && <p className="muted">{removing.map((m) => m.name).join(', ')}</p>}
          {needsHeir && (generics.length ? (
            <label>
              Sus bloques pasan a
              <MenuSelect label="Sus bloques pasan a" chosen={[chosen]} options={generics.map((g) => ({ value: g.id, label: g.name }))}
                onChange={([v]) => setHeir(v!)} />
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
