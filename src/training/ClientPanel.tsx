import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { copyPlan, endCoaching, listUnread, removeFromGroup, setClientGoal } from '../data/training.ts'
import { addDays, ceText, CLIMB_LEVELS, effortText, mondayOf, shortDate, todayLocal, type ClimbLevel } from '../lib/training.ts'
import { TrainingBar } from '../ui/TabBar.tsx'
import { Calendar, longDate, useTrainingData } from './Calendar.tsx'
import { Chat } from './Chat.tsx'
import { ClimbList } from './Climbs.tsx'
import { phaseAttr, SummaryLines, useClientSummary } from './Clients.tsx'
import { WeekRow } from './kinds.tsx'
import { Marks } from './Marks.tsx'
import { COACH_TABS, loadTrainingData, plansFor, type TrainingData } from './TrainingPage.tsx'

const DAYNAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const weekday = (d: string) => DAYNAMES[new Date(`${d}T00:00:00Z`).getUTCDay()]

/** La ficha de un cliente para su entrenador: cómo va, lo último que hizo y lo que puede hacer con él. */
export function ClientPanel({ today = todayLocal() }: { today?: string }) {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const [data, setData] = useState<TrainingData>()
  const [error, setError] = useState<string | null>(null)
  const [unread, setUnread] = useState(0)
  const navigate = useNavigate()
  const load = useCallback(() => loadTrainingData().then(setData).catch(() => setError('No se pudo cargar el panel')), [])
  useEffect(() => { void load() }, [load])
  const readUnread = useCallback(() => {
    listUnread().then((l) => setUnread(l.filter((m) => m.coach_id === profile!.id).length)).catch(() => {})
  }, [profile])
  useEffect(() => { readUnread() }, [readUnread])

  const active = data?.links.some((l) => l.coach_id === profile!.id && l.client_id === id && l.status === 'activo')
  return (
    <main className="narrow training client-page">
      {error && <p role="alert" className="error">{error}</p>}
      {!data && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {data && !active && (
        <>
          <RouterLink to="/entreno?tab=clientes" className="back">‹ Clientes</RouterLink>
          <p className="muted">No entrenas a esta persona.</p>
        </>
      )}
      {data && active && <Panel data={data} id={id} me={profile!.id} today={today} onRead={readUnread} onChange={load} />}
      <TrainingBar items={COACH_TABS} current="clientes" badges={{ clientes: unread }} onChange={(t) => navigate(`/entreno?tab=${t}`)} />
    </main>
  )
}

function Panel({ data, id, me, today, onRead, onChange }: { data: TrainingData; id: string; me: string; today: string; onRead: () => void; onChange: () => Promise<unknown> }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = params.get('ver')
  const go = (ver?: string) => setParams(ver ? { ver } : {})
  const name = data.names.get(id) ?? 'Cliente'
  const level = data.levels.get(id) ?? null
  const link = data.links.find((l) => l.coach_id === me && l.client_id === id)
  const [goal, setGoal] = useState(link?.goal ?? '')
  const plans = useMemo(() => plansFor(data, id), [data, id])
  const training = useTrainingData(plans, id)
  const summary = useClientSummary(id, data, today)
  const [reply, setReply] = useState<{ id: string; label: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const titles = useMemo(() => new Map([...(training.details?.values() ?? [])].flatMap((d) => d.sessions.map((s) => [s.id, s.title] as const))), [training.details])
  const done = training.logs.filter((l) => l.done).sort((a, b) => b.date.localeCompare(a.date))
  const title = (planSession: string | null) => titles.get(planSession ?? '') ?? 'Sesión'
  const label = (logId: string) => {
    const l = training.logs.find((x) => x.id === logId)
    return l && `«${title(l.plan_session_id)}» del ${shortDate(l.date)}`
  }
  const detailsOf = (logId: string) => training.marks.filter((m) => m.session_log_id === logId && m.sets_done?.length).map((m) =>
    `${training.exercises.get(m.exercise_id)?.name ?? 'Ejercicio'}: ${[ceText(m.sets_done!) && `CE ${ceText(m.sets_done!)}`, effortText(m.sets_done!) && `por serie: ${effortText(m.sets_done!)}`].filter(Boolean).join(' · ')}`)
  const answer = (logId: string) => { setReply({ id: logId, label: label(logId)! }); go('chat') }

  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(today), i))
  const inWeek = training.allDays.filter((d) => week.includes(d.date))
  const plan = summary.plan
  const group = plan?.group_id ? data.groups.find((g) => g.id === plan.group_id && g.coach_id === me) : undefined
  const back = <button type="button" className="back" onClick={() => go()}>‹ {name}</button>

  if (view === 'chat') {
    return (
      <>
        {back}
        <h1>{name}</h1>
        <p className="muted page-sub">Tu cliente</p>
        <Chat coachId={me} clientId={id} me={me} title={`Chat con ${name}`} reply={reply} onReplied={() => setReply(null)} sessionLabel={label} onRead={onRead} />
      </>
    )
  }
  if (view === 'marcas') {
    return <>{back}<h1>Marcas</h1><p className="muted page-sub">{name}</p><Marks logs={training.marks} exercises={[...training.exercises.values()]} today={today} /></>
  }
  if (view === 'calendario') {
    return <>{back}<h1>Su plan</h1><p className="muted page-sub">{name}</p><Calendar plans={plans} data={training} today={today} readOnly level={level} /></>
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
              <small>{shortDate(l.date)}{l.rpe != null && ` · esfuerzo ${l.rpe}/10`}</small>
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
  return (
    <>
      <RouterLink to="/entreno?tab=clientes" className="back">‹ Clientes</RouterLink>
      <h1>{name}</h1>
      <p className="muted page-sub">
        {`Nivel ${CLIMB_LEVELS[level as ClimbLevel]?.toLowerCase() ?? 'sin indicar'}`}
        {inWeek.length > 0 && ` · ${inWeek.filter((d) => d.done).length} de ${inWeek.length} sesiones`}
      </p>
      {(error || training.error) && <p role="alert" className="error">{error ?? training.error}</p>}
      <div className="client-card" data-fase={phaseAttr(summary.sum)}>
        <SummaryLines {...summary} name={name} goal={goal} />
      </div>
      <div className="card strip">
        <WeekRow label="Su semana" days={week} on={(d) => training.allDays.filter((x) => x.date === d)} today={today} onDay={() => go('calendario')} />
      </div>
      {last ? (
        <section className="card last-session" aria-label="Última sesión">
          <strong>{`${weekday(last.date)} · ${title(last.plan_session_id)}`}</strong>
          <small>{[last.rpe != null && `Esfuerzo ${last.rpe} de 10`, ...detailsOf(last.id)].filter(Boolean).join(' · ') || longDate(last.date)}</small>
          {last.comment && <p>{`“${last.comment}”`}</p>}
        </section>
      ) : <p className="muted">Todavía no ha apuntado ninguna sesión.</p>}
      <button type="button" className="big-button" onClick={() => (last ? answer(last.id) : go('chat'))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4Z" /></svg>
        {last ? 'Responder' : 'Escribirle'}
      </button>
      {plan?.owner_id === me
        ? <RouterLink className="ghost" to={`/entreno/planes/${plan.id}`}>Ver y cambiar su plan</RouterLink>
        : <button type="button" className="ghost" onClick={() => go('calendario')}>Ver su plan</button>}
      {plan && group && (
        <button type="button" className="ghost" onClick={() => {
          if (!window.confirm(`¿Copiar el plan solo para ${name}? Saldrá del grupo ${group.name}.`)) return
          copyPlan(plan.id, { client: id })
            .then(async (copy) => { await removeFromGroup(group.id, id); navigate(`/entreno/planes/${copy}`) })
            .catch(() => setError('No se pudo personalizar el plan'))
        }}>{`Personalizar solo para ${name}`}</button>
      )}
      <button type="button" className="ghost" onClick={() => go('marcas')}>Sus marcas</button>
      <details className="more">
        <summary>Más</summary>
        <Goal coachId={me} clientId={id} saved={goal} onSaved={(g) => { setGoal(g); void onChange() }} />
        {done.length > 0 && <button type="button" className="ghost" onClick={() => go('sesiones')}>Todas sus sesiones</button>}
        <button type="button" className="ghost" onClick={() => go('calendario')}>Su calendario</button>
        <button type="button" className="ghost danger" onClick={() => {
          if (!window.confirm(`¿Dejar de entrenar a ${name}? Saldrá de tus grupos.`)) return
          endCoaching(id).then(() => navigate('/entreno?tab=clientes')).catch(() => setError('No se pudo terminar'))
        }}>Dejar de entrenar</button>
      </details>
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
