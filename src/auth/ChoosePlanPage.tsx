import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { choosePlan, managedSiteIds, requestManagement } from '../data/manageRequests.ts'
import { listSites, type Site } from '../data/sites.ts'
import { requestPlan } from '../data/subscriptions.ts'
import { plain } from '../admin/userSearch.ts'
import type { Plan } from '../lib/plans.ts'
import { ask } from '../ui/ask.ts'
import { useAuth } from './AuthProvider.tsx'
import { Loading } from './guards.tsx'
import { safeReturnPath } from './LoginPage.tsx'
import { usePaidOn } from './usePaid.ts'

const FACHADA = 'M4 21V6l8-3 8 3v15M9 21v-5h6v5M9 9h.01M15 9h.01M9 12.5h.01M15 12.5h.01'
type Choice = { id: Plan | null; name: string; short: string; hint: string; icon: string }
const CHOICES: Choice[] = [
  { id: null, name: 'Gratuita', short: 'la gratuita', hint: 'Entrar en las paredes con su código y apuntar', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 20a7 7 0 0 1 14 0' },
  { id: 'basica', name: 'Básica', short: 'la Básica', hint: 'Además, crear bloques y salir en Comunidad', icon: 'M12 5v14M5 12h14' },
  { id: 'entrenamiento', name: 'Entrenamiento', short: 'Entrenamiento', hint: 'La Básica, y entrenar a tu aire o con entrenador', icon: 'M13 3L5 14h6l-1 7 8-11h-6z' },
  { id: 'entrenador', name: 'Entrenador', short: 'Entrenador', hint: 'La Básica, y herramientas para entrenar a otros', icon: 'M9 8a3 3 0 1 0 0-.01M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M17 14a6 6 0 0 1 4 6' },
  { id: 'sitio', name: 'Administrador de sitio', short: 'Administrador de sitio', hint: 'La Básica, y gestionar tu rocódromo', icon: FACHADA },
]
const note = (c: Choice) => (c.id === null ? 'Entras con la gratuita. Puedes pedir otra cuando quieras desde tu suscripción.'
  : `Entras ya con la gratuita. ${c.id === 'basica' ? 'La Básica' : `El plan ${c.name}`} se activa cuando ${c.id === 'basica' ? 'la' : 'lo'} acepte quien administra la app.`)

const Pick = ({ icon, name, hint, on, onPick }: { icon: string; name: string; hint: string; on: boolean; onPick: () => void }) => (
  <li>
    <button type="button" className="sel" aria-pressed={on} onClick={onPick}>
      <span className="av" aria-hidden="true"><svg viewBox="0 0 24 24" className="trazo"><path d={icon} /></svg></span>
      <span><strong>{name}</strong><small>{hint}</small></span>
    </button>
  </li>
)
const Back = ({ onClick, children }: { onClick: () => void; children?: ReactNode }) => (
  <div className="nav-top">
    <button type="button" className="back-nav" onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Atrás</button>
    {children}
  </div>
)

/**
 * `/elegir-cuenta`: qué cuenta se quiere, recién creada y con el cobro encendido.
 * Con `?rocodromo`, solo elegir rocódromo (tras un «no te han aceptado»).
 */
export function ChoosePlanPage() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const onlySite = params.has('rocodromo')
  const paid = usePaidOn()
  const [choice, setChoice] = useState(CHOICES[1]!)
  const [picking, setPicking] = useState(onlySite)
  /** A dónde se va al guardar: se apunta antes, porque al leer el perfil esta pantalla ya deja de hacer falta */
  const [dest, setDest] = useState(safeReturnPath(params.get('volver')))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (paid === null) return <Loading />
  if (!paid) return <Navigate to="/" replace />
  if (!onlySite && !profile?.choose_plan) return <Navigate to={dest} replace />

  async function save(action: () => Promise<unknown>, then: string) {
    setBusy(true)
    setError(null)
    try {
      await action()
      setDest(then)
      if (!onlySite) await refreshProfile()
      await navigate(then, { replace: true })
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const failed = error && <p role="alert" className="error">{error}</p>

  async function leave() {
    if (await ask('La cuenta ya está creada. Si sales ahora, elegirás el tipo la próxima vez que entres.', 'Salir')) {
      await signOut()
      await navigate('/', { replace: true })
    }
  }

  if (picking) {
    return (
      <SitePick busy={busy} failed={failed} onBack={() => (onlySite ? void navigate('/', { replace: true }) : setPicking(false))}
        onSend={(site) => void save(() => (onlySite ? requestManagement(site) : choosePlan('sitio', site)), `/mi-rocodromo/${site}`)}
        onMissing={() => void save(() => (onlySite ? requestPlan('sitio') : choosePlan('sitio')), '/mi-rocodromo/nuevo')} />
    )
  }
  const pasos = Number(localStorage.getItem('alta-pasos')) || 3
  return (
    <main className="narrow">
      <Back onClick={() => void leave()} />
      <h1>Crear cuenta</h1>
      <div className="steps" aria-hidden="true">{Array.from({ length: pasos }, (_, i) => <i key={i} className="on" />)}</div>
      <p className="muted">Paso {pasos} de {pasos} · Tu cuenta</p>
      <h2>¿Qué cuenta quieres?</h2>
      <ul className="rows ulist">
        {CHOICES.map((c) => <Pick key={c.name} icon={c.icon} name={c.name} hint={c.hint} on={c === choice} onPick={() => setChoice(c)} />)}
      </ul>
      <p className="muted">{note(choice)}</p>
      {failed}
      <button type="button" className="ancho" disabled={busy} onClick={() => (choice.id === 'sitio' ? setPicking(true) : void save(() => choosePlan(choice.id), dest))}>Seguir con {choice.short}</button>
    </main>
  )
}

function SitePick({ busy, failed, onBack, onSend, onMissing }: { busy: boolean; failed: ReactNode; onBack: () => void; onSend: (site: string) => void; onMissing: () => void }) {
  const [data, setData] = useState<{ sites: Site[]; taken: Set<string> } | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [site, setSite] = useState<string | null>(null)
  const load = useCallback(() => Promise.all([listSites(), managedSiteIds()]).then(
    ([sites, taken]) => { setData({ sites: sites.filter((s) => s.kind === 'rocodromo' && s.status === 'aprobado'), taken }); setWrong(null) },
    (e: Error) => setWrong(e.message)), [])
  useEffect(() => { void load() }, [load])

  return (
    <main className="narrow elegir-roco">
      <Back onClick={onBack} />
      <h1>¿Qué rocódromo vas a llevar?</h1>
      <input type="search" placeholder="Buscar rocódromo" aria-label="Buscar rocódromo" value={search} onChange={(e) => setSearch(e.target.value)} />
      {wrong && <><p role="alert" className="error">{wrong}</p><button type="button" onClick={() => void load()}>Reintentar</button></>}
      {!data && !wrong && <p className="muted" aria-busy="true">Cargando…</p>}
      <ul className="rows ulist" aria-label="Rocódromos">
        {data?.sites.filter((s) => s.id === site || plain(s.name).includes(plain(search.trim()))).map((s) => (
          <Pick key={s.id} icon={FACHADA} name={s.name} hint={data.taken.has(s.id) ? 'Ya tiene administrador' : 'Sin administrador'} on={s.id === site} onPick={() => setSite(s.id)} />
        ))}
      </ul>
      <button type="button" className="secondary ancho otro" disabled={busy} onClick={onMissing}>No está en la lista</button>
      {site && data && <p className="muted">{data.taken.has(site) ? 'Se lo preguntamos a quien ya lo lleva. Cuando acepte, podrás gestionarlo.' : 'Todavía no lo lleva nadie. Te tiene que aceptar quien administra la app.'}</p>}
      {failed}
      <button type="button" className="ancho" disabled={busy || !site} onClick={() => onSend(site!)}>Enviar solicitud</button>
    </main>
  )
}
