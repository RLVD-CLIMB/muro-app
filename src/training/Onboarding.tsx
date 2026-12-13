import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { getAthlete, saveAthlete, setClimbLevel } from '../data/training.ts'
import { answered, assess, GROUPS, visible, withDerived, type Answers } from '../lib/onboarding.ts'
import { CLIMB_LEVELS, phaseOf } from '../lib/training.ts'
import { createFromSpec } from './createPlan.ts'
import { QuestionField } from './QuestionField.tsx'
import { KindIcon } from './kinds.tsx'
import { Templates } from './Templates.tsx'

const DRAFT = 'spraywall-cuestionario'
type Draft = { step: number; answers: Partial<Answers> }
function loadDraft(): Draft | null {
  try { return JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Draft | null } catch { return null }
}
const saveDraft = (d: Draft) => { try { localStorage.setItem(DRAFT, JSON.stringify(d)) } catch { /* sin almacenamiento, no se guarda el borrador */ } }
const clearDraft = () => { try { localStorage.removeItem(DRAFT) } catch { /* nada que borrar */ } }

const DAYNAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

/** Primera vez de quien se entrena solo: unas preguntas y sale un plan que luego se puede cambiar. */
export function Onboarding({ me, today, onDone, onCancel }: { me: string; today: string; onDone: () => void; onCancel?: () => void }) {
  const navigate = useNavigate()
  const draft = loadDraft()
  const [step, setStep] = useState<'start' | 'own' | 'coach' | number>(draft?.step ?? (onCancel ? 0 : 'start'))
  const [answers, setAnswers] = useState<Partial<Answers>>(draft?.answers ?? { material: [], dias: [], roca: [], otro: [] })
  useEffect(() => { if (typeof step === 'number') saveDraft({ step: Math.min(step, GROUPS.length - 1), answers }) }, [step, answers])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const back = (to: 'start' | number) => <button type="button" className="link plan-back" onClick={() => setStep(to)}>Atrás</button>

  if (step === 'start') return (
    <section className="onboarding welcome" aria-label="Empezar">
      <span className="welcome-icon"><KindIcon kind="dedos" size={44} /></span>
      <h2>¿Empezamos?</h2>
      <p className="muted">Contesta unas preguntas y te preparo un plan que luego puedes cambiar.</p>
      <button type="button" className="today-go" onClick={() => setStep(0)}>Prepárame un plan</button>
      <button type="button" className="link" onClick={() => setStep('own')}>Crear mi propio plan</button>
      <button type="button" className="link" onClick={() => setStep('coach')}>Ya tengo entrenador</button>
    </section>
  )
  if (step === 'coach') return (
    <section className="onboarding" aria-label="Tu entrenador">
      {back('start')}
      <h2>Tu entrenador</h2>
      <p>Tiene que buscarte en la app e invitarte. Cuando lo haga, verás aquí su invitación para aceptarla.</p>
    </section>
  )
  if (step === 'own') return (
    <section className="onboarding" aria-label="Crear mi propio plan">
      {back('start')}
      <h2>Empieza con uno hecho, o en blanco</h2>
      <Templates clientId={me} today={today} />
    </section>
  )

  if (step < GROUPS.length) {
    const todo = visible(answers).filter((q) => q.group === step)
    const ready = todo.every((q) => answered(q, answers))
    return (
      <section className="onboarding" aria-label="Cuestionario">
        {step === 0 && onCancel ? <button type="button" className="link plan-back" onClick={onCancel}>Cancelar</button> : back(step === 0 ? 'start' : step - 1)}
        <progress max={GROUPS.length} value={step + 1} aria-label="Pantalla" />
        <p className="muted">{`${step + 1} de ${GROUPS.length}`}</p>
        <h2>{GROUPS[step]}</h2>
        {todo.map((q) => <QuestionField key={q.key} q={q} a={answers} onChange={(v) => setAnswers({ ...answers, [q.key]: v })} />)}
        <button type="button" className="today-go" disabled={!ready} onClick={() => setStep(step + 1)}>{step === GROUPS.length - 1 ? 'Ver mi plan' : 'Siguiente'}</button>
        <p className="muted">Se guarda lo que contestas: puedes salir y seguir otro día.</p>
      </section>
    )
  }

  const filled = withDerived(answers as Answers, today)
  const result = assess(filled, today)
  const first = result.plan.blocks[0]!.sessions
  const create = (adjust: boolean) => {
    setBusy(true)
    setError(null)
    createFromSpec(result.plan, me, today)
      .then(async (id) => {
        await setClimbLevel(me, result.level).catch(() => {}) // el plan ya está; el nivel se puede poner en Perfil
        // Rehacer el cuestionario no borra lo aprendido: opiniones e historial siguen
        const old = await getAthlete().catch(() => null)
        await saveAthlete({ answers: { ...filled, opinion: old?.answers.opinion }, planId: id, history: old?.history }).catch(() => {}) // sin esto solo se pierde poder rehacerlo
        clearDraft()
        if (adjust) navigate(`/entreno/planes/${id}`)
        else onDone()
      })
      .catch(() => { setError('No se pudo crear el plan'); setBusy(false) })
  }
  return (
    <section className="onboarding" aria-label="Tu plan">
      {back(GROUPS.length - 1)}
      <h2>{`Nivel ${CLIMB_LEVELS[result.level].toLowerCase()} · ${first.length} días por semana`}</h2>
      <div className="phase-line">
        {result.plan.blocks.map((b) => <span key={b.name} data-fase={phaseOf(b.goal)} style={{ flex: b.weeks }}>{b.name}</span>)}
      </div>
      <div className="card">
        <strong>Lo que he tenido en cuenta</strong>
        <ul>{result.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
      <h3>Tu semana</h3>
      <ul className="agenda" aria-label="Tu semana">
        {first.map((s) => (
          <li key={s.weekday} className="onboarding-day">
            <span className="node" data-tipo={s.kind}><KindIcon kind={s.kind} size={16} /></span>
            <span><b>{`${DAYNAMES[s.weekday]} · ${s.title}`}</b><small>{s.exercises.map((e) => e.name).join(', ')}</small></span>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="error">{error}</p>}
      <button type="button" className="today-go" disabled={busy} onClick={() => create(false)}>Me vale, empezar</button>
      <button type="button" className="link" disabled={busy} onClick={() => create(true)}>Quiero ajustarlo</button>
    </section>
  )
}
