import { BackLink } from '../ui/BackLink.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { dropPlanRequests, listCharged, listPlanRequests, listSubscriptions, paidAccounts, setCharge, setSubscription, type PlanRequest } from '../data/subscriptions.ts'
import { PLANS, planSummary, type Plan } from '../lib/plans.ts'
import { createGenericUser, deleteUser, listMembers, resetPassword, setAdmin, setTrainingRoles, type Member } from '../data/members.ts'
import { listSiteAdmins } from '../data/siteAdmin.ts'
import { PASSWORD_HINT, passwordProblem } from '../auth/password.ts'
import { initials } from '../lib/initials.ts'
import { shortDay } from '../lib/today.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { Switch } from '../ui/Switch.tsx'
import { joinedBetween, matchesSearch, shortDate } from './userSearch.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { ask } from '../ui/ask.ts'

const ICONS = {
  progreso: 'M4 19V9M10 19V5M16 19v-7M3 19h18',
  admin: 'M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6Z',
  clave: 'M6 11h12v9H6ZM8 11V8a4 4 0 0 1 8 0v3',
  borrar: 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
}
function Action({ icon, label, name, danger, disabled, onClick }: { icon: string; label: string; name: string; danger?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" className={`rowlink noarrow${danger ? ' danger' : ''}`} aria-label={name} disabled={disabled} onClick={onClick}>
        <span className="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg></span>
        <span className="txt">{label}</span>
      </button>
    </li>
  )
}

const kind = (m: Member) => (m.isOwner ? 'Administrador principal' : m.isAdmin ? 'Administrador' : m.isGeneric ? 'Genérico' : m.isCoach ? 'Entrenador' : null)
const people = (n: number) => `${n} ${n === 1 ? 'usuario' : 'usuarios'}`

export function UsersPage() {
  const { profile } = useAuth()
  const owner = Boolean(profile?.is_owner)
  // Desde «Por hacer» se llega con la persona ya elegida
  const asked = useSearchParams()[0].get('usuario')
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** A quién se está a punto de eliminar (uno o varios) */
  const [removing, setRemoving] = useState<Member[]>([])
  /** Sobre quién está abierta la hoja de opciones: una persona (⋯) o las seleccionadas */
  const [target, setTarget] = useState<{ ids: string[]; bulk: boolean } | null>(asked ? { ids: [asked], bulk: false } : null)
  const [charged, setCharged] = useState<Set<string>>(new Set())
  const navigate = useNavigate()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [heir, setHeir] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [filtering, setFiltering] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [resetting, setResetting] = useState<Member | null>(null)
  const [password, setPassword] = useState('')
  const [plans, setPlans] = useState<Map<string, Plan[]>>(new Map())
  const [notice, setNotice] = useState<string | null>(null)
  /** Los planes pedidos; `null` con las cuentas de pago apagadas, y entonces no se habla de cobrar */
  const [wanted, setWanted] = useState<PlanRequest[] | null>(null)
  const [runsSite, setRunsSite] = useState<ReadonlySet<string>>(new Set())

  const reload = useCallback(
    () => Promise.all([
      listMembers().then(setMembers),
      listSubscriptions().then(setPlans),
      listCharged().then(setCharged),
      paidAccounts().then((on) => (on ? listPlanRequests() : null)).catch(() => null).then(setWanted),
      listSiteAdmins().then((a) => setRunsSite(new Set(a.map((x) => x.userId)))),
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
    setTarget(null)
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

  const toggle = (id: string) => setSelected((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next })
  // Solo cuentan los que se ven: lo que quedó oculto por la búsqueda no se toca
  const chosenMembers = visible.filter((m) => selected.has(m.id))

  // ── La hoja: actúa sobre los de la hoja a los que se les puede hacer
  const sheet = members?.filter((m) => target?.ids.includes(m.id)) ?? []
  const one = sheet.length === 1 ? sheet[0]! : null
  const persons = sheet.filter((m) => !m.isGeneric)
  const who = one ? one.name : people(sheet.length)
  const toMake = sheet.filter((m) => canToggleAdmin(m) && !m.isAdmin)
  const toUnmake = sheet.filter((m) => canToggleAdmin(m) && m.isAdmin)
  const toDelete = sheet.filter(canDelete)

  const plansOf = (m: Member) => plans.get(m.id) ?? []
  /** El entrenamiento tiene además un rol: la suscripción y el rol van juntos en el mismo interruptor */
  const has = (m: Member, plan: Plan) => plansOf(m).includes(plan) || (plan === 'entrenador' && m.isCoach) || (plan === 'entrenamiento' && m.isSelfCoached)
  const asks = (plan: Plan) => (one ? wanted?.find((r) => r.userId === one.id && r.plan === plan) : undefined)
  const allHave = (plan: Plan) => persons.every((m) => has(m, plan))

  async function setPlan(plan: Plan) {
    const value = !allHave(plan)
    if (!value && plan === 'entrenador' && persons.some((m) => m.isCoach)
      && !await ask(`¿Quitar «Entrenador» a ${who}? Dejará de ver a sus clientes y sus grupos se vaciarán.`, 'Quitar «Entrenador»')) return
    run(async () => {
      for (const m of persons) {
        if (owner) await setSubscription(m.id, value ? [...new Set([...plansOf(m), plan])] : plansOf(m).filter((x) => x !== plan))
        if (plan === 'entrenador' && m.isCoach !== value) await setTrainingRoles(m.id, value, m.isSelfCoached)
        if (plan === 'entrenamiento' && m.isSelfCoached !== value) await setTrainingRoles(m.id, m.isCoach, value)
      }
    })
  }
  const allCharged = persons.length > 0 && persons.every((m) => charged.has(m.id))
  const toggleCharge = () => run(async () => { for (const m of persons) await setCharge(m.id, !allCharged) })

  async function changeAdmin(list: Member[], value: boolean) {
    const name = list.length === 1 ? `«${list[0]!.name}»` : people(list.length)
    const question = value
      ? `¿Hacer administrador a ${name}? Podrá gestionar paredes y usuarios, y borrar cualquier bloque.`
      : `¿Quitar el permiso de administrador a ${name}?`
    if (await ask(question, value ? 'Hacer administrador' : 'Quitar permiso')) run(async () => { for (const m of list) await setAdmin(m.id, value) })
  }

  const detail = (m: Member) => {
    const mine = plansOf(m)
    return [
      `Desde ${shortDate(m.joinedAt)}`,
      `${m.problems} ${m.problems === 1 ? 'bloque' : 'bloques'}`,
      kind(m),
      !m.isGeneric && `${planSummary(mine)}${wanted && mine.length && !charged.has(m.id) ? ' gratis' : ''}`,
      runsSite.has(m.id) && 'Rocódromo aprobado',
    ].filter(Boolean).join(' · ')
  }

  async function addGeneric(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    if (await run(() => createGenericUser(name))) setName('')
  }

  return (
    <main className="narrow">
      <div className="nav-top"><BackLink to="/admin" label="Administración" /></div>
      <h1>Usuarios</h1>
      {wanted && <div className="cobro-aviso">
        <span aria-hidden="true">💸</span>
        <span>{charged.size === 0
          ? <><strong>Ahora mismo no se cobra a nadie.</strong> «Cobrar» está apagado para todos; enciéndelo persona a persona cuando toque.</>
          : <><strong>«Cobrar» está encendido para {people(charged.size)}.</strong> Todavía no hay pasarela de pago: no se le cobra nada.</>}</span>
      </div>}
      <div className="search-filter">
        <input type="search" className="user-search" aria-label="Buscar usuarios" placeholder="Nombre o usuario"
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
      {error && !open && !resetting && !target && <p role="alert" className="error">{error}</p>}
      {members && visible.length === 0 && <p className="muted">Nadie con esos filtros</p>}
      {members && visible.length > 0 && <p className="muted">Toca a alguien para seleccionarlo.</p>}
      {members && visible.length > 0 && (
        <ul className="rows ulist" aria-label="Usuarios">
          {visible.map((m) => (
            <li key={m.id}>
              <button type="button" className="sel" aria-pressed={selected.has(m.id)} aria-label={`Seleccionar a ${m.name}`} onClick={() => toggle(m.id)}>
                <span className="av" aria-hidden="true">{initials(m.name)}</span>
                <span><strong>{m.name}</strong><small>{detail(m)}</small></span>
              </button>
              <button type="button" className="icon-btn" disabled={busy} aria-label={`Acciones de ${m.name}`}
                onClick={() => { setError(null); setNotice(null); setTarget({ ids: [m.id], bulk: false }) }}>⋯</button>
            </li>
          ))}
        </ul>
      )}
      {chosenMembers.length > 0 && (
        <div className="bulk" role="toolbar" aria-label="Acciones en masa">
          <span>{chosenMembers.length} {chosenMembers.length === 1 ? 'seleccionado' : 'seleccionados'}</span>
          <div>
            <button type="button" className="secondary" onClick={() => setSelected(new Set())}>Deseleccionar</button>
            <button type="button" disabled={busy} onClick={() => { setError(null); setNotice(null); setTarget({ ids: chosenMembers.map((m) => m.id), bulk: true }) }}>Opciones</button>
          </div>
        </div>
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

      {target && sheet.length > 0 && (
        <Sheet title={target.bulk ? `${sheet.length} ${sheet.length === 1 ? 'persona' : 'personas'}` : sheet[0]!.name} onClose={close}>
          <p className="sub">{target.bulk ? 'Se aplica a todas las elegidas' : detail(sheet[0]!)}</p>
          {persons.length > 0 && (
            <>
              <p className="grupo-titulo">Suscripciones</p>
              <ul className="grupo">
                {PLANS.filter((p) => owner || p.id === 'entrenamiento' || p.id === 'entrenador').map((p) => (
                  <Switch key={p.id} label={p.name} hint={asks(p.id) ? `Lo ha pedido el ${shortDay(asks(p.id)!.since)}` : p.hint} name={`${p.name}: ${who}`} on={allHave(p.id)} disabled={busy} onClick={() => setPlan(p.id)} />
                ))}
              </ul>
              {owner && one && wanted?.some((r) => r.userId === one.id) && <button type="button" className="link" disabled={busy} onClick={() => run(() => dropPlanRequests(one.id))}>Quitar lo que ha pedido</button>}
              {owner && wanted && (
                <ul className="grupo">
                  <Switch label="Cobrar" hint={allCharged ? 'Encendido: aún no hay pasarela de pago' : 'Apagado: tiene lo de arriba gratis'} name={`Cobrar: ${who}`} on={allCharged} disabled={busy} onClick={toggleCharge} />
                </ul>
              )}
            </>
          )}
          <p className="grupo-titulo">Cuenta</p>
          <div className="menu-sheet">
            <ul className="grupo">
              {one && !one.isGeneric && <Action icon={ICONS.progreso} label="Ver progreso" name={`Ver progreso de ${who}`} onClick={() => navigate(`/admin/usuarios/${one.id}`)} />}
              {toMake.length > 0 && <Action icon={ICONS.admin} label="Hacer administrador" name={`Hacer administrador a ${who}`} disabled={busy} onClick={() => changeAdmin(toMake, true)} />}
              {toUnmake.length > 0 && <Action icon={ICONS.admin} label="Quitar administrador" name={`Quitar administrador a ${who}`} disabled={busy} onClick={() => changeAdmin(toUnmake, false)} />}
              {one && canReset(one) && <Action icon={ICONS.clave} label="Contraseña provisional" name={`Restablecer contraseña de ${who}`} onClick={() => { setPassword(''); setResetting(one); setTarget(null) }} />}
              {toDelete.length > 0 && <Action danger icon={ICONS.borrar} label={toDelete.length === 1 ? 'Eliminar usuario…' : `Eliminar ${people(toDelete.length)}…`} name={`Eliminar a ${who}`}
                onClick={() => { setError(null); setHeir(''); setRemoving(toDelete); setTarget(null) }} />}
            </ul>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions"><button type="button" disabled={busy} onClick={close}>Listo</button></div>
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
