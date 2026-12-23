import { CoachQuestionnaires, PendingQuestionnaires } from './Questionnaires.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { messageText, kindLabel, shortDate, todayLocal } from '../lib/training.ts'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listMembers } from '../data/members.ts'
import { clientLevels, copyPlan, listGroups, listLinks, listPlans, listUnread, markRead, respondInvite, type Group, type Link, type Message, type Plan } from '../data/training.ts'
import { Guide } from '../ui/Guide.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { TabBar, TrainingBar } from '../ui/TabBar.tsx'
import { longDate } from './Calendar.tsx'
import { Chat } from './Chat.tsx'
import { initials } from '../lib/initials.ts'
import { Clients } from './Clients.tsx'
import { CoachHome } from './CoachHome.tsx'
import { Groups } from './Groups.tsx'
import { ClimbList } from './Climbs.tsx'
import { ConsentBanner } from './Consent.tsx'
import { Library } from './Library.tsx'
import { MyMarks } from './Marks.tsx'
import { MyPlan } from './MyPlan.tsx'
import { Onboarding } from './Onboarding.tsx'
import { KindIcon, kindProps } from './kinds.tsx'
import { Templates } from './Templates.tsx'
import { PlansList } from './PlansList.tsx'
import { Today } from './Today.tsx'


export const COACH_TABS: [string, string][] = [['resumen', 'Hoy'], ['clientes', 'Clientes'], ['planes', 'Planes'], ['biblioteca', 'Ejercicios']]

export type TrainingData = { links: Link[]; plans: Plan[]; groups: Group[]; names: Map<string, string>; levels: Map<string, string | null> }

export const loadTrainingData = (): Promise<TrainingData> => Promise.all([listLinks(), listPlans(), listGroups(), listMembers(), clientLevels()])
  .then(([links, plans, groups, members, levels]) => ({ links, plans, groups, names: new Map(members.map((m) => [m.id, m.name])), levels }))

/** Los planes de una persona: los suyos y los de sus grupos. */
export function plansFor(data: TrainingData, id: string): Plan[] {
  const groups = new Set(data.groups.filter((g) => g.members.includes(id)).map((g) => g.id))
  return data.plans.filter((p) => p.client_id === id || (p.group_id && groups.has(p.group_id)))
}

const SHOWCASE = [
  ['dedos', 'Lo que te toca hoy', 'Abres la app y ves tu sesión, con la semana entera debajo.'],
  ['test', 'Temporizador', 'Cuenta series y descansos: tú solo cuelgas.'],
  ['gimnasio', 'Cada ejercicio, explicado', 'Con foto o vídeo, series, tiempos y cargas.'],
  ['resistencia', 'Tus marcas', 'Apunta lo que haces y mira cómo mejora.'],
  ['movilidad', 'Con entrenador o por tu cuenta', 'Tu entrenador prepara el plan y lo sigue contigo.'],
] as const

function Intro({ name }: { name: string }) {
  const [invited, setInvited] = useState(false)
  const [copied, setCopied] = useState(false)
  return (
    <section className="training-intro" aria-labelledby="intro-titulo">
      <h2 id="intro-titulo">Entrena con un plan</h2>
      <ul className="showcase">
        {SHOWCASE.map(([kind, title, text]) => (
          <li key={title}>
            <span {...kindProps(kind)} aria-hidden="true"><KindIcon kind={kind} size={56} /></span>
            <strong>{title}</strong><p className="muted">{text}</p>
          </li>
        ))}
      </ul>
      <button type="button" className="today-go" onClick={() => setInvited(true)}>Tengo una invitación de entrenador</button>
      <p className="muted">Entreno será una suscripción aparte de la de bloques. Todavía no se cobra nada.</p>
      {invited && (
        <Sheet title="Entrar con tu entrenador" onClose={() => setInvited(false)}>
          <p className="muted">Tu entrenador te invita desde su app con tu nombre de usuario. La invitación te saldrá aquí, en Entreno, para aceptarla.</p>
          <p className="intro-user">
            <span><small className="muted">Tu nombre de usuario</small><strong>{name}</strong></span>
            <button type="button" className="link" onClick={() => { void navigator.clipboard?.writeText(name).then(() => setCopied(true)) }}>{copied ? 'Copiado' : 'Copiar'}</button>
          </p>
          <div className="sheet-actions"><button type="button" onClick={() => setInvited(false)}>Entendido</button></div>
        </Sheet>
      )}
    </section>
  )
}

/** Pestaña Entreno: el plan del entrenado y las herramientas del entrenador. */
export function TrainingPage({ today = todayLocal() }: { today?: string }) {
  const { profile, refreshProfile } = useAuth()
  const me = profile!.id
  const coach = Boolean(profile!.is_coach)
  const planner = coach || Boolean(profile!.is_self_coached)
  const [data, setData] = useState<TrainingData>()
  // La pestaña va en la dirección: cada cambio es un paso del historial y «atrás» vuelve a la anterior
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const tab = params.get('tab') ?? undefined
  const view = params.get('ver') ?? undefined
  const setTab = (t: string) => { if (t !== tab || view) setParams({ tab: t }) }
  const [error, setError] = useState<string | null>(null)
  const [planDay, setPlanDay] = useState<string>()
  const [asking, setAsking] = useState(false)
  const [unread, setUnread] = useState<Message[]>([])
  const readUnread = useCallback(() => { listUnread().then(setUnread).catch(() => {}) }, [])
  useEffect(() => { readUnread() }, [readUnread, tab])

  const load = useCallback(() => loadTrainingData().then((d) => { setData(d); return d }).catch(() => { setError('No se pudo cargar el entreno') }), [])
  useEffect(() => { load() }, [load])
  // El perfil se lee al entrar: un rol que el admin acabe de dar no se vería sin recargar
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la pestaña
  useEffect(() => { void refreshProfile() }, [])

  const myPlans = useMemo(() => (data ? plansFor(data, me) : []), [data, me])
  const myCoaches = data?.links.filter((l) => l.client_id === me && l.status === 'activo').map((l) => l.coach_id) ?? []
  const invites = data?.links.filter((l) => l.client_id === me && l.status === 'invitado') ?? []

  // «Mi entreno»: lo que uno entrena. «Mis clientes»: lo que prepara como entrenador.
  const trains = myPlans.length > 0 || Boolean(profile!.is_self_coached) || myCoaches.length > 0
  const mine: [string, string][] = trains
    ? [['hoy', 'Hoy'], ['plan', 'Plan'], ['marcas', 'Marcas'], ...(myCoaches.length ? [['entrenador', 'Chat'] as [string, string]] : [])]
    : []
  const theirs = coach ? COACH_TABS : []
  // Quien se entrena solo (sin ser entrenador) edita sus planes desde «Plan»
  const editing = planner && !coach && (tab === 'planes' || tab === 'biblioteca')
  const current = editing ? tab! : [...mine, ...theirs].find(([t]) => t === tab)?.[0] ?? mine[0]?.[0] ?? theirs[0]?.[0]
  const inClients = theirs.some(([t]) => t === current)
  const bar = inClients ? theirs : mine
  // En el chat el título es la persona; en el resto, el apartado
  const oneCoach = current === 'entrenador' && myCoaches.length === 1 ? data?.names.get(myCoaches[0]!) ?? 'Tu entrenador' : null
  const title = editing ? 'Mis planes' : oneCoach ?? { plan: 'Tu plan', planes: 'Planes', biblioteca: 'Biblioteca' }[current as string]
    ?? bar.find(([t]) => t === current)?.[1] ?? 'Entreno'
  // «Asignar el siguiente» trae a quién y desde cuándo: el plan que se elija se copia para esa persona
  const next = current === 'planes' && coach && data?.links.find((l) => l.coach_id === me && l.client_id === params.get('para') && l.status === 'activo')?.client_id
  const from = params.get('desde') ?? today
  const subtitle = oneCoach ? 'Tu entrenador' : next ? `Elige el siguiente de ${data!.names.get(next) ?? 'tu cliente'}, desde el ${shortDate(from)}` : {
    hoy: longDate(today), marcas: 'Cómo vas mejorando', biblioteca: 'Toca uno para ver cómo se hace',
  }[current as string]
  const go = (t: string) => { setPlanDay(undefined); setTab(t) }

  const fromCoach = unread.filter((m) => m.client_id === me)
  const fromClients = unread.filter((m) => m.coach_id === me)
  const note = fromCoach[0]
  const badges = { entrenador: fromCoach.length, resumen: fromClients.length }
  // Las pantallas del entrenador ponen su propia cabecera
  const own = current === 'resumen' || current === 'clientes'

  // Quien se entrena solo y aún no tiene plan empieza por las preguntas
  const starting = Boolean(data && profile!.is_self_coached && myPlans.length === 0 && myCoaches.length === 0 && (current === 'hoy' || current === 'plan'))

  async function answer(coachId: string, accept: boolean) {
    setError(null)
    try {
      await respondInvite(coachId, accept)
      await load()
    } catch {
      setError('No se pudo responder a la invitación')
    }
  }

  const mode = data && coach && trains && !view && (
    <div className="seg mode" role="group" aria-label="Mi entreno o mis clientes">
      <button type="button" aria-pressed={!inClients} onClick={() => go('hoy')}>Mi entreno</button>
      <button type="button" aria-pressed={inClients} onClick={() => go('resumen')}>Mis clientes</button>
    </div>
  )

  return (
    <main className="narrow training">
      {!own && <h1>{data ? title : 'Entreno'}</h1>}
      {!own && data && subtitle && <p className="muted page-sub">{subtitle}</p>}
      {/* Como en la maqueta: a la altura del título. En «Plan» ese hueco es del lápiz y en el chat, de la persona */}
      {!own && current !== 'plan' && current !== 'entrenador' && !editing && <ProfileButton />}
      {!own && mode}
      {data && (coach || trains || invites.length > 0) && <ConsentBanner />}
      {error && <p role="alert" className="error">{error}</p>}
      {!data && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {invites.length > 0 && (
        <section className="card" aria-label="Invitaciones">
          {invites.map((l) => (
            <div key={l.coach_id} className="invite">
              <p className="invite-who">
                <span className="av" aria-hidden="true">{initials(data!.names.get(l.coach_id) ?? 'E')}</span>
                <span><strong>{data!.names.get(l.coach_id) ?? 'Un entrenador'}</strong> quiere entrenarte. Verá tus marcas y comentarios.</span>
              </p>
              <div className="row-buttons">
                <button type="button" onClick={() => answer(l.coach_id, true)}>Aceptar</button>
                <button type="button" className="secondary" onClick={() => answer(l.coach_id, false)}>Rechazar</button>
              </div>
            </div>
          ))}
        </section>
      )}
      {data && !inClients && myCoaches.length > 0 && <PendingQuestionnaires me={me} names={data.names} />}
      {data && !current && <Intro name={profile!.display_name} />}
      {editing && (
        <div className="seg" role="group" aria-label="Qué editar">
          <button type="button" aria-pressed={current === 'planes'} onClick={() => setTab('planes')}>Planes</button>
          <button type="button" aria-pressed={current === 'biblioteca'} onClick={() => setTab('biblioteca')}>Ejercicios</button>
        </div>
      )}
      {data && current === 'hoy' && note && (
        <div className="coach-note">
          <button type="button" onClick={() => go('entrenador')}>
            <strong>{data.names.get(note.coach_id) ?? 'Tu entrenador'} <em>Nuevo</em></strong>
            <span>«{messageText(note)}»</span>
          </button>
          <button type="button" aria-label="Marcar como leído"
            onClick={() => { markRead(note.coach_id, me, note.created_at).then(readUnread).catch(() => setError('No se pudo marcar como leído')) }}>×</button>
        </div>
      )}
      {starting && <Onboarding me={me} today={today} onDone={() => { void load(); go('hoy') }} />}
      {data && current === 'hoy' && !starting && <Today plans={myPlans} clientId={me} today={today} level={profile!.climb_level ?? null}
        onDay={(d) => { setPlanDay(d); setTab('plan') }} onReplaced={() => { void load() }} />}
      {data && current === 'plan' && !starting && <MyPlan plans={myPlans} clientId={me} today={today} level={profile!.climb_level ?? null} start={planDay} onReplaced={() => { void load() }}
        onEdit={planner ? () => setTab('planes') : undefined} />}
      {data && current === 'marcas' && <MyMarks clientId={me} today={today} />}
      {data && (current === 'marcas' || (current === 'hoy' && !starting)) && <ClimbList key={current} clientId={me} today={today} />}
      {data && current === 'entrenador' && myCoaches.map((c) => (
        <Chat key={c} coachId={c} clientId={me} me={me} onRead={readUnread} heading={myCoaches.length > 1} title={`Chat con ${data.names.get(c) ?? 'tu entrenador'}`} />
      ))}
      {data && current === 'resumen' && <CoachHome data={data} me={me} unread={fromClients} today={today} view={view} mode={mode} />}
      {data && current === 'clientes' && (view === 'cuestionarios' ? <CoachQuestionnaires />
        : view === 'grupos' ? <Groups data={data} me={me} onChange={load} />
        : <Clients mode={mode} data={data} me={me} onChange={load} today={today} unread={fromClients.map((m) => m.client_id)} />)}
      {data && current === 'planes' && asking && <Onboarding me={me} today={today} onCancel={() => setAsking(false)} onDone={() => { setAsking(false); void load(); go('plan') }} />}
      {data && current === 'planes' && !asking && (
        <>
          {!coach && <button type="button" className="today-go" onClick={() => setAsking(true)}>Prepárame un plan con unas preguntas</button>}
          <h2 className="planes-h">Mis planes</h2>
          <PlansList data={data} me={me} coach={coach} onPick={next ? (p) => {
            copyPlan(p.id, { client: next }, from).then((id) => navigate(`/entreno/planes/${id}`)).catch(() => setError('No se pudo copiar el plan'))
          } : undefined} />
          <h2 className="planes-h">Empezar con una plantilla</h2>
          <p className="goal-pills">
            {(['dedos', 'gimnasio', 'resistencia', 'movilidad'] as const).map((k) => <span key={k} {...kindProps(k)}>{k === 'gimnasio' ? 'Fuerza' : kindLabel(k)}</span>)}
          </p>
          <Templates clientId={next || (coach ? null : me)} today={next ? from : today} />
        </>
      )}
      {data && current === 'biblioteca' && <Library me={me} />}
      {data && current === 'hoy' && <Guide key="atleta" screen="atleta" />}
      {data && current === 'resumen' && !view && <Guide key="entrenador" screen="entrenador" />}
      {data && current ? <TrainingBar items={bar} current={editing ? 'plan' : current} onChange={go} badges={badges} /> : <TabBar />}
    </main>
  )
}
