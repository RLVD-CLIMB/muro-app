import { useEffect, useMemo, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import type { Plan } from '../data/training.ts'
import { ceText, CLIMB_LEVELS, compliance, shortDate, todayLocal, type ClimbLevel } from '../lib/training.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { Calendar, useTrainingData } from './Calendar.tsx'
import { Chat } from './Chat.tsx'
import { Marks } from './Marks.tsx'
import { loadTrainingData, plansFor, type TrainingData } from './TrainingPage.tsx'


/** Panel de un cliente para su entrenador: cumplimiento, sesiones con comentarios, plan, marcas y chat. */
export function ClientPanel({ today = todayLocal() }: { today?: string }) {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const [data, setData] = useState<TrainingData>()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { loadTrainingData().then(setData).catch(() => setError('No se pudo cargar el panel')) }, [])

  const active = data?.links.some((l) => l.coach_id === profile!.id && l.client_id === id && l.status === 'activo')
  const plans = useMemo(() => (data ? plansFor(data, id) : []), [data, id])
  return (
    <main className="narrow">
      <p><RouterLink to="/entreno?tab=clientes">← Clientes</RouterLink></p>
      <h1>{data?.names.get(id) ?? 'Cliente'}</h1>
      {data && active && <p className="muted">Nivel: {CLIMB_LEVELS[data.levels.get(id) as ClimbLevel] ?? 'sin indicar'}</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {!data && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {data && !active && <p className="muted">No entrenas a esta persona.</p>}
      {data && active && <Panel clientId={id} level={data.levels.get(id) ?? null} me={profile!.id} name={data.names.get(id) ?? 'tu cliente'} plans={plans} today={today} />}
      <TabBar />
    </main>
  )
}

type Tab = 'sesiones' | 'plan' | 'marcas' | 'chat'

function Panel({ clientId, level, me, name, plans, today }: { clientId: string; level: string | null; me: string; name: string; plans: Plan[]; today: string }) {
  const data = useTrainingData(plans, clientId)
  const [tab, setTab] = useState<Tab>('sesiones')
  const [reply, setReply] = useState<{ id: string; label: string } | null>(null)
  const titles = useMemo(() => new Map([...(data.details?.values() ?? [])].flatMap((d) => d.sessions.map((s) => [s.id, s.title] as const))), [data.details])
  const done = data.logs.filter((l) => l.done).sort((a, b) => b.date.localeCompare(a.date))
  const label = (logId: string) => {
    const l = data.logs.find((x) => x.id === logId)
    return l && `«${titles.get(l.plan_session_id ?? '') ?? 'Sesión'}» del ${shortDate(l.date)}`
  }
  const sum = compliance(data.allDays, data.logs, today)

  return (
    <>
      <p className="card summary" aria-label="Resumen">
        Últimas 4 semanas: <strong>{sum.done} de {sum.due}</strong> sesiones
        {sum.due > 0 && ` (${Math.round((sum.done / sum.due) * 100)}\u00a0%)`}
        {sum.rpe != null && <> · esfuerzo medio <strong>{String(sum.rpe).replace('.', ',')}</strong></>}
      </p>
      <div className="seg" role="tablist" aria-label="Apartados">
        {(['sesiones', 'plan', 'marcas', 'chat'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {{ sesiones: 'Sesiones', plan: 'Plan', marcas: 'Marcas', chat: 'Chat' }[t]}
          </button>
        ))}
      </div>
      {data.error && <p role="alert" className="error">{data.error}</p>}
      {tab === 'sesiones' && (
        done.length === 0 ? <p className="muted">Todavía no ha apuntado ninguna sesión.</p> : (
          <ul className="plain-list session-logs" aria-label="Sesiones hechas">
            {done.map((l) => (
              <li key={l.id}>
                <strong>{titles.get(l.plan_session_id ?? '') ?? 'Sesión'}</strong>
                <span className="muted">{shortDate(l.date)}{l.rpe != null && ` · esfuerzo ${l.rpe}/10`}</span>
                {l.comment && <p>«{l.comment}»</p>}
                {data.marks.filter((m) => m.session_log_id === l.id && m.sets_done?.length).map((m) => (
                  <p key={m.id} className="muted">{data.exercises.get(m.exercise_id)?.name ?? 'Ejercicio'}: CE {ceText(m.sets_done!)}</p>
                ))}
                <button type="button" className="link" onClick={() => { setReply({ id: l.id, label: label(l.id)! }); setTab('chat') }}>Responder</button>
              </li>
            ))}
          </ul>
        )
      )}
      {tab === 'plan' && <Calendar plans={plans} data={data} today={today} readOnly level={level} />}
      {tab === 'marcas' && <Marks logs={data.marks} exercises={[...data.exercises.values()]} today={today} />}
      {tab === 'chat' && <Chat coachId={me} clientId={clientId} me={me} title={`Chat con ${name}`}
        reply={reply} onReplied={() => setReply(null)} sessionLabel={label} />}
    </>
  )
}
