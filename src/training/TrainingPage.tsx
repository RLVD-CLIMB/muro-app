import { PendingQuestionnaires } from './Questionnaires.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { kindLabel, todayLocal } from '../lib/training.ts'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link as To, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { usePaid } from '../auth/usePaid.ts'
import { listMembers } from '../data/members.ts'
import { listLastMessages, listUnread, watchInbox } from '../data/chat.ts'
import type { Message } from '../lib/chat.ts'
import { clientLevels, listGroups, listLinks, listPlans, respondInvite, type Group, type Link, type Plan } from '../data/training.ts'
import { Guide } from '../ui/Guide.tsx'
import { BackLink } from '../ui/BackLink.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { Badge, TabBar, TrainingBar } from '../ui/TabBar.tsx'
import { useUp } from '../ui/trail.ts'
import { longDate } from './Calendar.tsx'
import { Conversation } from './chat/Conversation.tsx'
import { Conversations, type Talk } from './chat/Conversations.tsx'
import { useBack } from './chat/useBack.ts'
import { initials } from '../lib/initials.ts'
import { Clients } from './Clients.tsx'
import { CoachHome } from './CoachHome.tsx'
import { CoachPlans } from './CoachPlans.tsx'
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


/** Cuántas conversaciones esperan, no cuántos mensajes */
const people = (list: Message[]) => new Set(list.map((m) => `${m.coach_id} ${m.client_id}`)).size

export const COACH_TABS: [string, string][] = [['resumen', 'Hoy'], ['clientes', 'Clientes'], ['mensajes', 'Mensajes'], ['planes', 'Planes']]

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
  const paid = usePaid()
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
      {paid ? <p className="muted">Entreno es una suscripción aparte de la de bloques. <To to="/perfil/cuenta">Pedir la mía</To></p>
        : <p className="muted">Entreno será una suscripción aparte de la de bloques. Todavía no se cobra nada.</p>}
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
  // La pestaña va en la dirección. «Atrás» desde cualquiera vuelve a Hoy, no a todas las que se han visto
  const [params, setParams] = useSearchParams()
  const up = useUp()
  const goBack = useBack()
  // Los ejercicios del entrenador están dentro de Planes; la dirección de antes sigue valiendo
  const library = coach && params.get('tab') === 'biblioteca'
  const tab = library ? 'planes' : params.get('tab') ?? undefined
  const view = library ? 'ejercicios' : params.get('ver') ?? undefined
  const setTab = (t: string) => { if (t !== tab || view) up(`/entreno?tab=${t}`) }
  /** Lo que se abre encima de una pestaña (el chat, editar el plan): «atrás» vuelve a ella */
  const over = (t: string) => setParams({ tab: t })
  const [error, setError] = useState<string | null>(null)
  const [planDay, setPlanDay] = useState<string>()
  const [asking, setAsking] = useState(false)
  const [adding, setAdding] = useState(false) // un ejercicio nuevo, desde «Mis planes»
  const [unread, setUnread] = useState<Message[]>([])
  const readUnread = useCallback(() => { listUnread().then(setUnread).catch(() => {}) }, [])
  useEffect(() => { readUnread() }, [readUnread, tab])
  useEffect(() => watchInbox(readUnread), [readUnread])

  const load = useCallback(() => loadTrainingData().then((d) => { setData(d); return d }).catch(() => { setError('No se pudo cargar el entreno') }), [])
  useEffect(() => { load() }, [load])
  // Escribe alguien que aceptó con la app ya abierta: hasta volver a leer los clientes, no hay conversación que enseñar
  useEffect(() => {
    if (data && unread.some((m) => !data.links.some((l) => l.coach_id === m.coach_id && l.client_id === m.client_id && l.status === 'activo'))) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar mensajes: con `data` no pararía si la lista no cambia
  }, [unread, load])
  // El perfil se lee al entrar: un rol que el admin acabe de dar no se vería sin recargar
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la pestaña
  useEffect(() => { void refreshProfile() }, [])

  const myPlans = useMemo(() => (data ? plansFor(data, me) : []), [data, me])
  const myCoaches = data?.links.filter((l) => l.client_id === me && l.status === 'activo').map((l) => l.coach_id) ?? []
  // Con quien ya no se entrena, el chat se queda para leer si llegaron a escribirse
  const past = data?.links.filter((l) => l.client_id === me && l.status === 'terminado').map((l) => l.coach_id).join() ?? ''
  const [written, setWritten] = useState<string[]>([])
  useEffect(() => {
    if (past) listLastMessages().then((ms) => setWritten(past.split(',').filter((c) => ms.some((m) => m.coach_id === c && m.client_id === me)))).catch(() => {})
  }, [past, me])
  const talk = (coach_id: string, client_id: string, ended: boolean): Talk => {
    const who = coach_id === me ? client_id : coach_id
    return { coach_id, client_id, ended, name: data!.names.get(who) ?? (coach_id === me ? 'Cliente' : 'Tu entrenador'), to: coach_id === me ? `/entreno/clientes/${who}?ver=chat` : `/entreno?tab=entrenador&con=${who}` }
  }
  const myTalks = [...myCoaches.map((c) => talk(c, me, false)), ...written.filter((c) => !myCoaches.includes(c)).map((c) => talk(c, me, true))]
  const invites = data?.links.filter((l) => l.client_id === me && l.status === 'invitado') ?? []

  // «Mi entreno»: lo que uno entrena. «Mis clientes»: lo que prepara como entrenador.
  const trains = myPlans.length > 0 || Boolean(profile!.is_self_coached) || myTalks.length > 0
  const mine: [string, string][] = trains
    ? [['hoy', 'Hoy'], ['plan', 'Plan'], ['marcas', 'Marcas'], ...(myTalks.length ? [['entrenador', 'Chat'] as [string, string]] : [])]
    : []
  const theirs = coach ? COACH_TABS : []
  // Quien se entrena solo (sin ser entrenador) edita sus planes desde «Plan»
  const editing = planner && !coach && (tab === 'planes' || tab === 'biblioteca')
  const current = editing ? tab! : [...mine, ...theirs].find(([t]) => t === tab)?.[0] ?? mine[0]?.[0] ?? theirs[0]?.[0]
  const inClients = theirs.some(([t]) => t === current)
  const bar = inClients ? theirs : mine
  // Con una sola conversación, «Chat» la abre; con varias, primero la lista
  const open = current === 'entrenador' ? myTalks.find((t) => t.coach_id === params.get('con')) ?? (myTalks.length === 1 ? myTalks[0] : undefined) : undefined
  const title = editing ? 'Mis planes' : { plan: 'Tu plan', planes: 'Planes', entrenador: 'Mensajes' }[current as string]
    ?? bar.find(([t]) => t === current)?.[1] ?? 'Entreno'
  // «Asignar el siguiente» trae a quién
  const next = data?.links.find((l) => l.coach_id === me && l.client_id === params.get('para') && l.status === 'activo')?.client_id
  const waiting = people(inClients ? unread.filter((m) => m.coach_id === me) : unread.filter((m) => m.client_id === me))
  const pending = waiting === 0 ? 'Todo contestado' : waiting === 1 ? '1 persona espera respuesta' : `${waiting} personas esperan respuesta`
  const subtitle = {
    hoy: longDate(today), marcas: 'Cómo vas mejorando', biblioteca: 'Toca uno para ver cómo se hace', entrenador: pending, mensajes: pending,
  }[current as string]
  const go = (t: string) => { setPlanDay(undefined); if (t === 'entrenador' && t !== tab) over(t); else setTab(t) }
  // Sin pestaña en la dirección, se le pone la que se ve: así «atrás» la reconoce
  const unnamed = data && current && !params.get('tab')
  useEffect(() => { if (unnamed) setParams((p) => { p.set('tab', current); return p }, { replace: true }) }, [unnamed, current, setParams])

  const fromCoach = unread.filter((m) => m.client_id === me)
  const fromClients = unread.filter((m) => m.coach_id === me)
  const badges = { entrenador: fromCoach.length, mensajes: people(fromClients) }
  // Las pantallas del entrenador ponen su propia cabecera
  const own = current === 'resumen' || current === 'clientes' || (coach && current === 'planes')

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

  const mode = data && coach && trains && (!view || current === 'planes') && (
    <div className="seg mode" role="group" aria-label="Mi entreno o mis clientes">
      <button type="button" aria-pressed={!inClients} onClick={() => { if (inClients) go('hoy') }}>Mi entreno</button>
      <button type="button" aria-pressed={inClients} onClick={() => { if (!inClients) go('resumen') }}>Mis clientes{!inClients && <Badge n={people(fromClients)} />}</button>
    </div>
  )

  if (open) {
    return (
      <main className="narrow training">
        <Conversation key={open.coach_id} coachId={open.coach_id} clientId={me} me={me} name={open.name} subtitle={open.ended ? 'Ya no entrenáis juntos' : 'Tu entrenador'} readOnly={open.ended}
          others={people(fromCoach.filter((m) => m.coach_id !== open.coach_id))} onRead={readUnread} onBack={() => goBack(myTalks.length > 1 ? '/entreno?tab=entrenador' : '/entreno?tab=hoy')} />
      </main>
    )
  }
  return (
    <main className="narrow training">
      {editing && <div className="nav-top"><BackLink to="/entreno?tab=plan" label="Tu plan" /></div>}
      {!own && (editing && current === 'biblioteca' ? (
        <div className="title-row">
          <h1>{title}</h1>
          <button type="button" className="plus" aria-label="Ejercicio nuevo" onClick={() => setAdding(true)}>+</button>
        </div>
      ) : data && current === 'mensajes' ? <div className="title-row con-flecha"><BackLink to="/entreno?tab=resumen" label="" name="Volver a Hoy" /><h1>{title}</h1></div>
        : <h1>{data ? title : 'Entreno'}</h1>)}
      {!own && data && subtitle && <p className="muted page-sub">{subtitle}</p>}
      {/* Como en la maqueta: a la altura del título. En «Plan» ese hueco es del lápiz */}
      {!own && current !== 'plan' && !editing && <ProfileButton />}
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
          <button type="button" aria-pressed={current === 'planes'} onClick={() => setParams({ tab: 'planes' }, { replace: true })}>Planes</button>
          <button type="button" aria-pressed={current === 'biblioteca'} onClick={() => setParams({ tab: 'biblioteca' }, { replace: true })}>Ejercicios</button>
        </div>
      )}
      {starting && <Onboarding me={me} today={today} onDone={() => { void load(); go('hoy') }} />}
      {data && current === 'hoy' && !starting && <Today plans={myPlans} clientId={me} today={today} level={profile!.climb_level ?? null}
        onDay={(d) => { setPlanDay(d); setTab('plan') }} onReplaced={() => { void load() }} />}
      {data && current === 'plan' && !starting && <MyPlan plans={myPlans} clientId={me} today={today} level={profile!.climb_level ?? null} start={planDay} onReplaced={() => { void load() }}
        onEdit={planner ? () => (coach ? setTab('planes') : over('planes')) : undefined} />}
      {data && current === 'marcas' && <MyMarks clientId={me} today={today} />}
      {data && (current === 'marcas' || (current === 'hoy' && !starting)) && <ClimbList key={current} clientId={me} today={today} />}
      {data && current === 'entrenador' && <Conversations talks={myTalks} me={me} unread={fromCoach} />}
      {data && current === 'mensajes' && <Conversations me={me} unread={fromClients}
        talks={data.links.filter((l) => l.coach_id === me && l.status !== 'invitado').map((l) => talk(me, l.client_id, l.status === 'terminado'))} />}
      {data && current === 'resumen' && <CoachHome data={data} me={me} unread={fromClients} today={today} view={view} mode={mode} />}
      {data && current === 'clientes' && (view === 'grupos' || view === 'grupo' ? <Groups data={data} me={me} onChange={load} today={today} unread={fromClients.map((m) => m.client_id)} />
        : <Clients view={view} mode={mode} data={data} me={me} onChange={load} today={today} unread={fromClients.map((m) => m.client_id)} />)}
      {data && coach && current === 'planes' && <CoachPlans key={next} data={data} me={me} today={today} view={view} person={next} mode={mode} onChange={load} />}
      {data && !coach && current === 'planes' && asking && <Onboarding me={me} today={today} onCancel={() => setAsking(false)} onDone={() => { setAsking(false); void load(); go('plan') }} />}
      {data && !coach && current === 'planes' && !asking && (
        <>
          <button type="button" className="today-go" onClick={() => setAsking(true)}>Prepárame un plan con unas preguntas</button>
          <h2 className="planes-h">Mis planes</h2>
          <PlansList data={data} me={me} />
          <h2 className="planes-h">Empezar con una plantilla</h2>
          <p className="goal-pills">
            {(['dedos', 'gimnasio', 'resistencia', 'movilidad'] as const).map((k) => <span key={k} {...kindProps(k)}>{k === 'gimnasio' ? 'Fuerza' : kindLabel(k)}</span>)}
          </p>
          <Templates clientId={me} today={today} />
        </>
      )}
      {data && current === 'biblioteca' && <Library me={me} adding={adding} onAdded={() => setAdding(false)} />}
      {data && current === 'hoy' && <Guide key="atleta" screen="atleta" />}
      {data && current === 'resumen' && !view && <Guide key="entrenador" screen="entrenador" />}
      {data && current ? <TrainingBar items={bar} current={editing ? 'plan' : current} onChange={go} badges={badges} /> : <TabBar />}
    </main>
  )
}
