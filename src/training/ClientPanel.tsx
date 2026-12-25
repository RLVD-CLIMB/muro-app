import { BackLink } from '../ui/BackLink.tsx'
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listUnread, watchInbox } from '../data/chat.ts'
import { copyPlan, endCoaching, removeFromGroup, setClientGoal, type SessionLog } from '../data/training.ts'
import { doneText, effortWord } from '../lib/session.ts'
import { addDays, CLIMB_LEVELS, mondayOf, shortDate, sortBySection, todayLocal, type ClimbLevel } from '../lib/training.ts'
import { TrainingBar } from '../ui/TabBar.tsx'
import { useUp } from '../ui/trail.ts'
import { Calendar, longDate, useTrainingData } from './Calendar.tsx'
import { Conversation } from './chat/Conversation.tsx'
import { useBack } from './chat/useBack.ts'
import { ClimbList } from './Climbs.tsx'
import { ClientQuestionnaires } from './Questionnaires.tsx'
import { WeekRow, phaseProps } from './kinds.tsx'
import { Marks } from './Marks.tsx'
import { COACH_TABS, loadTrainingData, plansFor, type TrainingData } from './TrainingPage.tsx'
import { currentPlan } from './useCoachBoard.ts'
import { hurts } from '../lib/coachBoard.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { ask } from '../ui/ask.ts'

const DAYNAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const toolIcon = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
const weekday = (d: string) => DAYNAMES[new Date(`${d}T00:00:00Z`).getUTCDay()]

/** La ficha de un cliente para su entrenador: cómo va, lo último que hizo y lo que puede hacer con él. */
export function ClientPanel({ today = todayLocal() }: { today?: string }) {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const [data, setData] = useState<TrainingData>()
  const [error, setError] = useState<string | null>(null)
  const [unread, setUnread] = useState<Awaited<ReturnType<typeof listUnread>>>([])
  const up = useUp()
  const chatting = useSearchParams()[0].get('ver') === 'chat'
  const load = useCallback(() => loadTrainingData().then(setData).catch(() => setError('No se pudo cargar el panel')), [])
  useEffect(() => { void load() }, [load])
  const readUnread = useCallback(() => {
    listUnread().then((l) => setUnread(l.filter((m) => m.coach_id === profile!.id))).catch(() => {})
  }, [profile])
  useEffect(() => { readUnread(); return watchInbox(readUnread) }, [readUnread])

  const status = data?.links.find((l) => l.coach_id === profile!.id && l.client_id === id)?.status
  // Con quien ya no se entrena queda la conversación, para leer
  const open = status === 'activo' || (status === 'terminado' && chatting)
  return (
    <main className="narrow training client-page">
      {error && <p role="alert" className="error">{error}</p>}
      {!data && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {data && !open && (
        <>
          <div className="nav-top"><BackLink to="/entreno?tab=clientes" label="Clientes" /></div>
          <p className="muted">No entrenas a esta persona.</p>
        </>
      )}
      {data && open && <Panel data={data} id={id} me={profile!.id} today={today} ended={status === 'terminado'} others={new Set(unread.map((m) => m.client_id).filter((c) => c !== id)).size} onRead={readUnread} onChange={load} />}
      {!(chatting && open) && <TrainingBar items={COACH_TABS} current="clientes" badges={{ mensajes: new Set(unread.map((m) => m.client_id)).size }} onChange={(t) => up(`/entreno?tab=${t}`)} />}
    </main>
  )
}

function Panel({ data, id, me, today, ended, others, onRead, onChange }: { data: TrainingData; id: string; me: string; today: string; ended: boolean; others: number; onRead: () => void; onChange: () => Promise<unknown> }) {
  const navigate = useNavigate()
  const up = useUp()
  const goBack = useBack()
  const [params, setParams] = useSearchParams()
  const view = params.get('ver')
  const go = (ver?: string) => setParams(ver ? { ver } : {})
  const name = data.names.get(id) ?? 'Cliente'
  const level = data.levels.get(id) ?? null
  const link = data.links.find((l) => l.coach_id === me && l.client_id === id)
  const [goal, setGoal] = useState(link?.goal ?? '')
  const plans = useMemo(() => plansFor(data, id), [data, id])
  const training = useTrainingData(plans, id, true)
  const [sheet, setSheet] = useState<'menu' | 'objetivo' | null>(null)
  const [reply, setReply] = useState<{ id: string; label: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const titles = useMemo(() => new Map([...(training.details?.values() ?? [])].flatMap((d) => d.sessions.map((s) => [s.id, s.title] as const))), [training.details])
  const done = training.logs.filter((l) => l.done).sort((a, b) => b.date.localeCompare(a.date))
  const title = (planSession: string | null) => titles.get(planSession ?? '') ?? 'Sesión'
  const label = (logId: string) => {
    const l = training.logs.find((x) => x.id === logId)
    return l && `«${title(l.plan_session_id)}» del ${shortDate(l.date)}`
  }
  const order = useMemo(() => new Map([...(training.details?.values() ?? [])].flatMap((d) => sortBySection(d.exercises).map((e, i) => [e.id, i] as const))), [training.details])
  /** Ejercicio a ejercicio: cómo le fue y con cuánto. */
  const detailsOf = (logId: string) => training.marks.filter((m) => m.session_log_id === logId)
    .sort((a, b) => (order.get(a.session_exercise_id ?? '') ?? 0) - (order.get(b.session_exercise_id ?? '') ?? 0)).flatMap((m) => {
      const x = training.exercises.get(m.exercise_id)
      const said = [m.rpe != null && effortWord(m.rpe), doneText(null, m, x?.measure ?? 'libre')].filter(Boolean).join(' · ')
      return said ? [`${x?.name ?? 'Ejercicio'}: ${said}`] : []
    })
  const answer = (logId: string) => { setReply({ id: logId, label: label(logId)! }); go('chat') }

  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(today), i))
  const inWeek = training.allDays.filter((d) => week.includes(d.date))
  const plan = currentPlan(data, id, today)
  const current = training.allDays.find((d) => week.includes(d.date))
  const group = plan?.group_id ? data.groups.find((g) => g.id === plan.group_id && g.coach_id === me) : undefined
  const back = <div className="nav-top"><BackLink to={`/entreno/clientes/${id}`} label={name} /></div>

  if (view === 'chat') {
    return (
      <Conversation key={id} coachId={me} clientId={id} me={me} name={name} subtitle={ended ? 'Ya no entrenáis juntos' : current ? `Semana ${current.blockWeek} de ${current.block.weeks} · ${current.block.name}` : training.details ? 'Sin plan' : undefined} readOnly={ended} others={others}
        reply={reply} onReplied={() => setReply(null)} sessionLabel={label} onRead={onRead}
        onBack={() => goBack('/entreno?tab=mensajes')} onOpenProfile={ended ? undefined : () => go()} />
    )
  }
  if (view === 'marcas') {
    return <>{back}<h1>Marcas</h1><p className="muted page-sub">{name}</p><Marks logs={training.marks} exercises={[...training.exercises.values()]} today={today} /></>
  }
  if (view === 'cuestionarios') {
    return <>{back}<h1>Cuestionarios</h1><p className="muted page-sub">{name}</p><ClientQuestionnaires clientId={id} name={name} /></>
  }
  if (view === 'calendario') {
    return <>{back}<h1>Su plan</h1><p className="muted page-sub">{name}</p><Calendar plans={plans} data={training} today={today} start={params.get('dia') ?? undefined} coach={me} level={level} /></>
  }
  if (view === 'sesiones') {
    return (
      <>
        {back}
        <h1>Sesiones</h1>
        <ClimbList clientId={id} today={today} readOnly />
        <p className="muted page-sub">{name}</p>
        <ul className="session-logs" aria-label="Sesiones hechas">
          {done.map((l) => (
            <li key={l.id} className="card">
              <strong>{title(l.plan_session_id)}</strong>
              <small>{shortDate(l.date)}{l.rpe != null && ` · ${effortWord(l.rpe)}`}</small>
              {detailsOf(l.id).map((t) => <small key={t}>{t}</small>)}
              {l.comment && <p>«{l.comment}»</p>}
              <button type="button" className="link" onClick={() => answer(l.id)}>Responder</button>
            </li>
          ))}
        </ul>
      </>
    )
  }

  const last = done[0]
  // Una molestia no se queda tapada por la sesión siguiente: sigue a la vista una semana
  const hurt = done.slice(1).filter((l) => l.date > addDays(today, -7) && hurts(l.comment))
  const sessionCard = (l: SessionLog, name: string) => (
    <section key={l.id} className="card last-session" aria-label={name}>
      {name === 'Molestia' && <span className="phase-badge hurt">Molestia</span>}
      <strong>{`${weekday(l.date)} · ${title(l.plan_session_id)}`}</strong>
      <small>{l.rpe != null ? `Esfuerzo: ${effortWord(l.rpe)}` : longDate(l.date)}</small>
      {detailsOf(l.id).map((t) => <small key={t}>{t}</small>)}
      {l.comment && <p>{`“${l.comment}”`}</p>}
      <button type="button" className="link" onClick={() => answer(l.id)}>Responder</button>
    </section>
  )
  const thisWeek = current
  const doneCount = inWeek.filter((d) => d.done).length
  const personalize = async () => {
    if (!plan || !group || !await ask(`¿Copiar el plan solo para ${name}? Saldrá del grupo ${group.name}.`, 'Copiar plan')) return
    copyPlan(plan.id, { client: id })
      .then(async (copy) => { await removeFromGroup(group.id, id); navigate(`/entreno/planes/${copy}`) })
      .catch(() => setError('No se pudo personalizar el plan'))
  }
  const row = (icon: string, text: string, onClick: () => void, sub?: string) => (
    <li>
      <button type="button" className="row" onClick={onClick}>
        <span className="ico" aria-hidden="true">{icon}</span><span className="row-txt"><b>{text}</b>{sub && <small>{sub}</small>}</span><span className="chevron" aria-hidden="true">›</span>
      </button>
    </li>
  )
  return (
    <>
      <div className="nav-top">
        <BackLink to="/entreno?tab=clientes" label="Clientes" />
        <button type="button" className="icon-btn" aria-label={`Más opciones de ${name}`} onClick={() => setSheet('menu')}>⋯</button>
      </div>
      <div className="coach-head" {...phaseProps(thisWeek?.block, 'gris')}>
        <h1>{name}</h1>
        <span className="phase-badge">{thisWeek ? `${thisWeek.block.name} · semana ${thisWeek.blockWeek} de ${thisWeek.block.weeks}` : plan ? 'Plan sin sesiones' : 'Sin plan'}</span>
      </div>
      {(error || training.error) && <p role="alert" className="error">{error ?? training.error}</p>}
      <div className="card goal-card">
        <span className="ringc" style={{ '--p': inWeek.length ? (doneCount / inWeek.length) * 100 : 0 } as CSSProperties} aria-hidden="true"><span>{`${doneCount}/${inWeek.length}`}</span></span>
        <span>
          <strong>{goal || 'Sin objetivo apuntado'}</strong>
          <small>{`Esta semana ${doneCount} de ${inWeek.length} sesiones · nivel ${CLIMB_LEVELS[level as ClimbLevel]?.toLowerCase() ?? 'sin indicar'}`}</small>
        </span>
      </div>
      <div className="tools3">
        <button type="button" className="main" onClick={() => go('chat')}>{toolIcon('M4 5h16v11H9l-5 4Z')}Escribir</button>
        {plan?.owner_id === me
          ? <RouterLink to={`/entreno/planes/${plan.id}`}>{toolIcon('M4 6h16v14H4ZM4 10h16M9 3v5M15 3v5')}Su plan</RouterLink>
          : <button type="button" onClick={() => go('calendario')}>{toolIcon('M4 6h16v14H4ZM4 10h16M9 3v5M15 3v5')}Su plan</button>}
        <button type="button" onClick={() => go('marcas')}>{toolIcon('M4 4v16h16M7 15l4-5 3 3 5-6')}Marcas</button>
      </div>
      <div className="card strip">
        <p className="grupo-titulo">Su semana</p>
        <WeekRow label="Su semana" days={week} on={(d) => training.allDays.filter((x) => x.date === d)} today={today} onDay={() => go('calendario')} />
      </div>
      {hurt.map((l) => sessionCard(l, 'Molestia'))}
      {last ? sessionCard(last, 'Última sesión') : <p className="muted">Todavía no ha apuntado ninguna sesión.</p>}
      <ul className="rows">
        {row('📅', 'Su calendario', () => go('calendario'))}
        {plan && group && row('✏️', 'Personalizar su plan', personalize, `Copia solo para ${name}`)}
        {row('📝', 'Cuestionarios', () => go('cuestionarios'))}
        {row('🎯', 'Cambiar objetivo', () => setSheet('objetivo'))}
        {done.length > 0 && row('📋', 'Todas sus sesiones', () => go('sesiones'))}
      </ul>
      {sheet === 'menu' && (
        <Sheet title={name} onClose={() => setSheet(null)}>
          <div className="choices">
            <button type="button" className="secondary" onClick={() => go('chat')}>Escribirle</button>
            <button type="button" className="secondary danger" onClick={async () => {
              if (!await ask(`¿Dejar de entrenar a ${name}? Saldrá de tus grupos.`, 'Dejar de entrenar')) return
              endCoaching(id).then(() => up('/entreno?tab=clientes')).catch(() => setError('No se pudo terminar'))
            }}>{`Dejar de entrenar a ${name}…`}</button>
          </div>
        </Sheet>
      )}
      {sheet === 'objetivo' && (
        <Sheet title="Cambiar objetivo" onClose={() => setSheet(null)}>
          <Goal coachId={me} clientId={id} saved={goal} onSaved={(g) => { setGoal(g); void onChange() }} />
        </Sheet>
      )}
    </>
  )
}

function Goal({ coachId, clientId, saved, onSaved }: { coachId: string; clientId: string; saved: string; onSaved: (goal: string) => void }) {
  const [text, setText] = useState(saved)
  const [state, setState] = useState<'' | 'Guardado' | 'No se pudo guardar el objetivo'>('')
  return (
    <form className="client-goal" onSubmit={(e) => {
      e.preventDefault()
      setClientGoal(coachId, clientId, text).then(() => { setState('Guardado'); onSaved(text) }).catch(() => setState('No se pudo guardar el objetivo'))
    }}>
      <label>Qué quiere conseguir<input maxLength={120} value={text} onChange={(e) => { setText(e.target.value); setState('') }} /></label>
      <button type="submit" className="secondary">Guardar objetivo</button>
      {state && <p role="status" className="muted">{state}</p>}
    </form>
  )
}
