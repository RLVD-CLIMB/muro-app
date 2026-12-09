import { todayLocal } from '../lib/training.ts'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listMembers } from '../data/members.ts'
import { listGroups, listLinks, listPlans, respondInvite, setTrainingConsent, type Group, type Link, type Plan } from '../data/training.ts'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { MyCalendar } from './Calendar.tsx'
import { LevelPicker } from './Level.tsx'
import { Chat } from './Chat.tsx'
import { Clients } from './Clients.tsx'
import { CONSENT_TEXT } from './Consent.tsx'
import { Library } from './Library.tsx'
import { MyMarks } from './Marks.tsx'
import { PlansList } from './PlansList.tsx'


export type TrainingData = { links: Link[]; plans: Plan[]; groups: Group[]; names: Map<string, string>; levels: Map<string, string | null | undefined> }

export const loadTrainingData = (): Promise<TrainingData> => Promise.all([listLinks(), listPlans(), listGroups(), listMembers()])
  .then(([links, plans, groups, members]) => ({ links, plans, groups, names: new Map(members.map((m) => [m.id, m.name])), levels: new Map(members.map((m) => [m.id, m.climbLevel])) }))

/** Los planes de una persona: los suyos y los de sus grupos. */
export function plansFor(data: TrainingData, id: string): Plan[] {
  const groups = new Set(data.groups.filter((g) => g.members.includes(id)).map((g) => g.id))
  return data.plans.filter((p) => p.client_id === id || (p.group_id && groups.has(p.group_id)))
}

function Intro() {
  return (
    <section className="card training-intro" aria-labelledby="intro-titulo">
      <h2 id="intro-titulo">Entrena con un plan</h2>
      <ul>
        <li><strong>Tu plan en el muro.</strong> Mira qué te toca hoy, esta semana o este mes: dedos, gimnasio, resistencia, máximos o descanso.</li>
        <li><strong>Cada ejercicio, explicado.</strong> Con foto o vídeo de demostración, series, tiempos y cargas.</li>
        <li><strong>Tus marcas y tu progreso.</strong> Apunta lo que haces y mira cómo mejora cada ejercicio.</li>
        <li><strong>Con tu entrenador o por tu cuenta.</strong> Tu entrenador te prepara el plan y lo sigue contigo.</li>
      </ul>
      <p className="muted">Para empezar, pide a tu entrenador que te invite, o al administrador el autoentrenamiento.</p>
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
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') ?? undefined)
  const [error, setError] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)

  const load = useCallback(() => loadTrainingData().then(setData).catch(() => setError('No se pudo cargar el entreno')), [])
  useEffect(() => { load() }, [load])
  // El perfil se lee al entrar: un rol que el admin acabe de dar no se vería sin recargar
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la pestaña
  useEffect(() => { void refreshProfile() }, [])

  const myPlans = useMemo(() => (data ? plansFor(data, me) : []), [data, me])
  const myCoaches = data?.links.filter((l) => l.client_id === me && l.status === 'activo').map((l) => l.coach_id) ?? []
  const invites = data?.links.filter((l) => l.client_id === me && l.status === 'invitado') ?? []

  const tabs = [
    ...(myPlans.length || profile!.is_self_coached ? [['plan', 'Mi plan'], ['marcas', 'Marcas']] : []),
    ...(myCoaches.length ? [['entrenador', 'Entrenador']] : []),
    ...(coach ? [['clientes', 'Clientes']] : []),
    ...(planner ? [['planes', 'Planes'], ['biblioteca', 'Biblioteca']] : []),
  ] as [string, string][]
  const current = tabs.find(([t]) => t === tab)?.[0] ?? tabs[0]?.[0]

  async function answer(coachId: string, accept: boolean) {
    setError(null)
    try {
      if (accept && consent && !profile!.training_consent_at) { await setTrainingConsent(me, true); await refreshProfile() }
      await respondInvite(coachId, accept)
      await load()
    } catch {
      setError('No se pudo responder a la invitación')
    }
  }

  return (
    <main className="narrow">
      <h1>Entreno</h1>
      <ProfileButton />
      {error && <p role="alert" className="error">{error}</p>}
      {!data && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {invites.length > 0 && (
        <section className="card" aria-label="Invitaciones">
          {invites.map((l) => (
            <div key={l.coach_id} className="invite">
              <p><strong>{data!.names.get(l.coach_id) ?? 'Un entrenador'}</strong> quiere entrenarte. Verá tus marcas y comentarios.</p>
              <div className="row-buttons">
                <button type="button" onClick={() => answer(l.coach_id, true)}>Aceptar</button>
                <button type="button" className="secondary" onClick={() => answer(l.coach_id, false)}>Rechazar</button>
              </div>
            </div>
          ))}
          {!profile!.training_consent_at && (
            <label className="consent-check">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>{CONSENT_TEXT} <span className="muted">Opcional; se puede quitar en Perfil.</span></span>
            </label>
          )}
        </section>
      )}
      {data && tabs.length === 0 && <Intro />}
      {data && tabs.length > 1 && (
        <div className="seg" role="tablist" aria-label="Apartados">
          {tabs.map(([t, label]) => (
            <button key={t} type="button" role="tab" aria-selected={current === t} aria-pressed={current === t} onClick={() => setTab(t)}>{label}</button>
          ))}
        </div>
      )}
      {data && current === 'plan' && <LevelPicker />}
      {data && current === 'plan' && <MyCalendar plans={myPlans} clientId={me} today={today} level={profile!.climb_level ?? null} />}
      {data && current === 'marcas' && <MyMarks clientId={me} today={today} />}
      {data && current === 'entrenador' && myCoaches.map((c) => (
        <Chat key={c} coachId={c} clientId={me} me={me} title={`Chat con ${data.names.get(c) ?? 'tu entrenador'}`} />
      ))}
      {data && current === 'clientes' && <Clients data={data} me={me} onChange={load} />}
      {data && current === 'planes' && <PlansList data={data} me={me} coach={coach} />}
      {data && current === 'biblioteca' && <Library me={me} />}
      <TabBar />
    </main>
  )
}
