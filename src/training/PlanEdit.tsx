import { useState } from 'react'
import { useNavigate } from 'react-router'
import { saveBlock, type PlanDetail } from '../data/training.ts'
import { addDays, BLOCK_GOALS, mondayOf, colorOf, type PlanBlock, WEEKDAYS } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { DaysSheet } from './DaysSheet.tsx'
import { setDay } from './editWeek.ts'
import { ColorPicker, KindIcon, kindProps, phaseProps } from './kinds.tsx'
import { Templates } from './Templates.tsx'
import { ask } from '../ui/ask.ts'

const PHASES = ['base', 'fuerza', 'resistencia', 'descarga'] as const
type To = Parameters<typeof setDay>[4]
type Day = { monday: string; weekday: number }

/** Qué bloque de entrenamiento y qué semana suya caen en ese lunes. */
function slot(detail: PlanDetail, monday: string): { block: PlanBlock; n: number } | undefined {
  let start = mondayOf(detail.plan.start_date)
  for (const block of detail.blocks) {
    const n = Math.round((Date.parse(monday) - Date.parse(start)) / (7 * 86400000)) + 1
    if (n >= 1 && n <= block.weeks) return { block, n }
    start = addDays(start, block.weeks * 7)
  }
}

/** El plan propio en modo edición: se toca un día para cambiarlo, o el nombre de la fase. */
export function PlanEdit({ detail, me, today, weeks, done, onChanged, onMore, onReplaced }: {
  detail: PlanDetail; me: string; today: string; weeks: { monday: string; name: string }[]
  /** Los días (según el plan) con una sesión hecha. */
  done: Set<string>; onChanged: () => void; onMore: () => void
  /** El plan se ha sustituido por otro nuevo: su id. */
  onReplaced: (id?: string) => void
}) {
  const navigate = useNavigate()
  const [pick, setPick] = useState<Day | null>(null)
  const [goal, setGoal] = useState<Day | 'elegir' | null>(null)
  const [phase, setPhase] = useState<PlanBlock | null>(null)
  const [templates, setTemplates] = useState(false)
  const [days, setDays] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      setPick(null)
      setGoal(null)
      setPhase(null)
      onChanged()
    } catch {
      setError('No se pudo cambiar el plan')
    }
    setBusy(false)
  }
  const change = async (day: Day, to: To) => {
    const at = slot(detail, day.monday)
    if (!at) return
    const there = on(day.monday, day.weekday)
    if (there.length > 1 && !await ask(`Ese día tiene ${there.length} sesiones (${there.map((s) => s.title).join(', ')}). Se sustituyen todas.`, 'Sustituir sesiones')) return
    // La primera vez que se retoca una semana se copia entera; después solo cambia ese día
    const dates = at.block.custom_weeks.includes(at.n) ? [day.weekday] : [0, 1, 2, 3, 4, 5, 6]
    if (dates.some((d) => done.has(addDays(day.monday, d)))
      && !await ask('Ya hay sesiones hechas. Si lo cambias dejarán de salir como hechas en el plan; tus marcas se conservan.', 'Cambiar el día')) return
    void run(() => setDay(detail, at.block, at.n, day.weekday, to))
  }
  const on = (monday: string, weekday: number) => {
    const at = slot(detail, monday)
    if (!at) return []
    const week = at.block.custom_weeks.includes(at.n) ? at.n : null
    return detail.sessions.filter((s) => s.block_id === at.block.id && s.week === week && s.weekday === weekday)
  }
  const known = [...new Map(detail.sessions.map((s) => [`${s.kind}|${s.title}`, s])).values()]
  const dayName = (d: Day) => `${WEEKDAYS[d.weekday]} ${Number(addDays(d.monday, d.weekday).slice(8))}`

  return (
    <div className="plan-edit">
      <p className="warn">Toca un día para cambiarlo, o el nombre de la fase.</p>
      <button type="button" className="ghost" onClick={() => setDays(true)}>Días de entreno</button>
      <div className="duo">
        <button type="button" onClick={() => setTemplates(true)}>Plantillas</button>
        <button type="button" onClick={() => setGoal('elegir')}>+ Objetivo propio</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {weeks.map((w) => {
        const at = slot(detail, w.monday)
        if (!at) return null
        return (
          <section key={w.monday} className="plan-week" {...phaseProps(at.block)} aria-label={w.name}>
            <header>
              <strong>{w.name}</strong>
              <button type="button" className="phase-badge" onClick={() => setPhase(at.block)}>{`${at.block.name} ▾`}</button>
            </header>
            <ol className="agenda">
              {WEEKDAYS.map((name, weekday) => {
                const there = on(w.monday, weekday)
                const s = there[0]
                const title = there.map((x) => x.title).join(' + ')
                const d = { monday: w.monday, weekday }
                return (
                  <li key={name}>
                    <button type="button" disabled={busy} aria-label={`${dayName(d)}: ${title || 'descanso'}, cambiar`} onClick={() => setPick(d)}>
                      <span className="node" {...(s ? kindProps(s.kind) : {})}>{s ? <KindIcon kind={s.kind} size={16} /> : '+'}</span>
                      <span><b>{title || 'Añadir'}</b><small>{dayName(d)}</small></span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
      <button type="button" className="ghost" onClick={onMore}>Mis planes y ejercicios</button>

      {pick && !goal && (
        <Sheet title={dayName(pick)} onClose={() => setPick(null)}>
          <ul className="rows">
            {known.map((s) => (
              <li key={s.id}>
                <button type="button" className="row" disabled={busy} aria-pressed={on(pick.monday, pick.weekday)[0]?.title === s.title} onClick={() => change(pick, s)}>
                  <span className="num" {...kindProps(s.kind)}><KindIcon kind={s.kind} size={18} /></span><span><b>{s.title}</b></span>
                </button>
              </li>
            ))}
            <li><button type="button" className="row" disabled={busy} onClick={() => change(pick, null)}><span className="num" aria-hidden="true">☾</span><span><b>Descanso</b></span></button></li>
          </ul>
          <button type="button" className="ghost" onClick={() => setGoal(pick)}>+ Crear objetivo propio</button>
          <button type="button" className="ghost" onClick={() => navigate(`/entreno/planes/${detail.plan.id}`)}>Cambiar los ejercicios</button>
          <button type="button" className="link" onClick={() => setPick(null)}>Cancelar</button>
        </Sheet>
      )}
      {goal && (
        <GoalSheet day={goal === 'elegir' ? undefined : goal} monday={weeks.find((w) => slot(detail, w.monday))?.monday ?? mondayOf(today)} busy={busy}
          onClose={() => setGoal(null)} onSave={(day, kind, title) => change(day, { kind, title })} />
      )}
      {phase && (
        <Sheet title="Fase" onClose={() => setPhase(null)}>
          <p className="muted">{phase.weeks === 1 ? 'Cambia la semana de esta fase.' : `Cambia las ${phase.weeks} semanas de esta fase.`}</p>
          <ul className="rows">
            {PHASES.map((g) => (
              <li key={g}><button type="button" className="row" disabled={busy} aria-pressed={phase.goal === g}
                onClick={() => run(() => saveBlock({ name: BLOCK_GOALS[g], goal: g }, phase.id))}><span><b>{BLOCK_GOALS[g]}</b></span></button></li>
            ))}
          </ul>
          <ColorPicker value={colorOf(phase)} busy={busy} onPick={(color) => void run(() => saveBlock({ color }, phase.id))} />
          <button type="button" className="link" onClick={() => setPhase(null)}>Cancelar</button>
        </Sheet>
      )}
      {days && <DaysSheet detail={detail} me={me} today={today} done={done} onClose={() => setDays(false)} onChanged={(id) => { setDays(false); onReplaced(id) }} />}
      {templates && (
        <Sheet title="Plantillas" onClose={() => setTemplates(false)}>
          <p className="muted">Se crea un plan nuevo que luego puedes cambiar.</p>
          <Templates clientId={me} today={today} />
          <button type="button" className="link" onClick={() => setTemplates(false)}>Cancelar</button>
        </Sheet>
      )}
    </div>
  )
}

/** Un objetivo con nombre y color propios, puesto en un día. */
function GoalSheet({ day, monday, busy, onClose, onSave }: {
  day?: Day; monday: string; busy: boolean; onClose: () => void; onSave: (day: Day, kind: string, title: string) => void
}) {
  const [name, setName] = useState('')
  const [hue, setHue] = useState(330)
  const [weekday, setWeekday] = useState(0)
  const kind = `color-${hue}`
  return (
    <Sheet title="Objetivo propio" onClose={onClose}>
      <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(day ?? { monday, weekday }, kind, name.trim()) }}>
        <label>Nombre<input maxLength={20} required placeholder="Placa, hombro, cadera…" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Color<input type="range" className="hue" min={0} max={345} step={15} value={hue} onChange={(e) => setHue(Number(e.target.value))} /></label>
        <p className="goal-preview" {...kindProps(kind)}><KindIcon kind={kind} /> Así se verá en tu plan</p>
        {!day && (
          <div className="chips" role="group" aria-label="Qué día de esta semana">
            {WEEKDAYS.map((d, i) => <button key={d} type="button" aria-pressed={weekday === i} aria-label={d} onClick={() => setWeekday(i)}>{d[0]}</button>)}
          </div>
        )}
        <button type="submit" className="big-button" disabled={busy || !name.trim()}>Guardar</button>
        <button type="button" className="link" onClick={onClose}>Cancelar</button>
      </form>
    </Sheet>
  )
}
