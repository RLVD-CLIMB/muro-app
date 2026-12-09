import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listMembers } from '../data/members.ts'
import {
  copyPlan, deleteBlock, deletePlan, deleteSession, getPlan, listExercises, listGroups, listLinks, removeFromGroup, saveBlock, savePlan,
  saveSession, saveSessionExercise, type Exercise, type Group, type PlanDetail,
} from '../data/training.ts'
import { addDays, BLOCK_GOALS, mondayOf, type PlanBlock, planEnd, SESSION_KINDS, shortDate, todayLocal, WEEKDAYS } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { SessionSheet } from './SessionSheet.tsx'

const SPANS = { mes: 5, semestre: 26, año: 52 } as const

type Targets = { clients: { id: string; name: string }[]; groups: Group[] }
/** Destino en el menú: '' plantilla, 'c:<id>' cliente (o uno mismo), 'g:<id>' grupo */
const targetOf = (p: { client_id: string | null; group_id: string | null }) => (p.client_id ? `c:${p.client_id}` : p.group_id ? `g:${p.group_id}` : '')
const fromTarget = (t: string) => ({ client_id: t.startsWith('c:') ? t.slice(2) : null, group_id: t.startsWith('g:') ? t.slice(2) : null })

/** Editor de un plan: datos, línea de tiempo de bloques de entrenamiento y semana tipo con sus retoques. */
export function PlanEditor({ today = todayLocal() }: { today?: string }) {
  const { id = 'nuevo' } = useParams()
  const { profile } = useAuth()
  const me = profile!.id
  const coach = Boolean(profile!.is_coach)
  const navigate = useNavigate()
  const [detail, setDetail] = useState<PlanDetail | null | undefined>(id === 'nuevo' ? null : undefined)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [targets, setTargets] = useState<Targets>({ clients: [], groups: [] })
  const [form, setForm] = useState({ name: '', start_date: addDays(mondayOf(today), 7), target: coach ? '' : `c:${me}` })
  const [span, setSpan] = useState<keyof typeof SPANS>('semestre')
  const [blockId, setBlockId] = useState<string>()
  const [week, setWeek] = useState<number | null>(null)
  const [sheet, setSheet] = useState<{ id?: string; weekday: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const show = (d: PlanDetail | null) => {
    setDetail(d)
    if (d) setForm({ name: d.plan.name, start_date: d.plan.start_date, target: targetOf(d.plan) })
  }
  const reload = async () => { if (id !== 'nuevo') show(await getPlan(id)) }

  useEffect(() => {
    if (id !== 'nuevo') getPlan(id).then(show).catch(() => setError('No se pudo cargar el plan'))
    listExercises().then(setExercises).catch(() => {})
    Promise.all([listLinks(), listGroups(), listMembers()]).then(([links, groups, members]) => {
      const names = new Map(members.map((m) => [m.id, m.name]))
      const clients = links.filter((l) => l.coach_id === me && l.status === 'activo').map((l) => ({ id: l.client_id, name: names.get(l.client_id) ?? 'Cliente' }))
      setTargets({ clients, groups: groups.filter((g) => g.coach_id === me) })
    }).catch(() => {})
  }, [id, me])

  if (!profile!.is_coach && !profile!.is_self_coached) return <Navigate to="/entreno" replace />

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  const targetOptions = [
    ...(coach ? [{ value: '', label: 'Plantilla (sin asignar)' }] : []),
    { value: `c:${me}`, label: 'Para mí' },
    ...(coach ? targets.clients.map((c) => ({ value: `c:${c.id}`, label: c.name })) : []),
    ...(coach ? targets.groups.map((g) => ({ value: `g:${g.id}`, label: `Grupo ${g.name}` })) : []),
  ]

  function submitPlan(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return setError('Ponle nombre al plan')
    run(async () => {
      const saved = await savePlan({ name: form.name, start_date: form.start_date, ...fromTarget(form.target) }, detail?.plan.id)
      if (!detail) navigate(`/entreno/planes/${saved.id}`, { replace: true })
    })
  }

  const planForm = (
    <form className="card sheet-form" onSubmit={submitPlan} aria-label="Datos del plan">
      <label>Nombre<input maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label>Empieza la semana del
        <input type="date" value={form.start_date} onChange={(e) => e.target.value && setForm({ ...form, start_date: mondayOf(e.target.value) })} />
      </label>
      <label>Para
        <MenuSelect label="Para" chosen={[form.target]} options={targetOptions} onChange={([t]) => setForm({ ...form, target: t ?? '' })} />
      </label>
      <button type="submit" disabled={busy}>{detail ? 'Guardar datos' : 'Crear plan'}</button>
    </form>
  )

  if (detail === undefined && !error) return <main className="narrow"><p className="muted" aria-busy="true">Cargando…</p></main>
  if (!detail) {
    return (
      <main className="narrow">
        <p><Link to="/entreno">← Entreno</Link></p>
        <h1>Nuevo plan</h1>
        {error && <p role="alert" className="error">{error}</p>}
        {planForm}
      </main>
    )
  }

  const { plan, blocks, sessions } = detail
  const block = blocks.find((b) => b.id === blockId) ?? blocks[0]
  const totalWeeks = blocks.reduce((n, b) => n + b.weeks, 0)
  const custom = block && week !== null && block.custom_weeks.includes(week)
  const shownSessions = block ? sessions.filter((s) => s.block_id === block.id && s.week === (custom ? week : null)) : []
  const group = plan.group_id ? targets.groups.find((g) => g.id === plan.group_id) : undefined

  const addBlock = () => run(async () => {
    const b = await saveBlock({ plan_id: plan.id, position: (blocks.at(-1)?.position ?? -1) + 1, name: `Bloque ${blocks.length + 1}`, goal: 'base', weeks: 4 })
    setBlockId(b.id)
    setWeek(null)
  })
  const moveBlock = (b: PlanBlock, by: number) => run(async () => {
    const other = blocks[blocks.indexOf(b) + by]
    if (!other) return
    await saveBlock({ position: other.position }, b.id)
    await saveBlock({ position: b.position }, other.id)
  })
  // Retocar una semana: copia la semana tipo para cambiarla solo ahí
  const retouch = (b: PlanBlock, n: number) => run(async () => {
    for (const s of sessions.filter((x) => x.block_id === b.id && x.week === null)) {
      const copy = await saveSession({ block_id: b.id, week: n, weekday: s.weekday, position: s.position, kind: s.kind, title: s.title, notes: s.notes })
      for (const { id: _id, session_id: _s, ...e } of detail.exercises.filter((x) => x.session_id === s.id)) {
        await saveSessionExercise({ ...e, session_id: copy.id })
      }
    }
    await saveBlock({ custom_weeks: [...b.custom_weeks, n] }, b.id)
  })
  const unretouch = (b: PlanBlock, n: number) => run(async () => {
    for (const s of sessions.filter((x) => x.block_id === b.id && x.week === n)) await deleteSession(s.id)
    await saveBlock({ custom_weeks: b.custom_weeks.filter((w) => w !== n) }, b.id)
  })

  return (
    <main className="narrow plan-editor">
      <p><Link to="/entreno">← Entreno</Link></p>
      <h1>{plan.name}</h1>
      {error && <p role="alert" className="error">{error}</p>}
      {planForm}

      <section className="card" aria-labelledby="linea-titulo">
        <h2 id="linea-titulo">Bloques de entrenamiento</h2>
        <div className="seg" role="group" aria-label="Escala">
          {(Object.keys(SPANS) as (keyof typeof SPANS)[]).map((k) => (
            <button key={k} type="button" aria-pressed={span === k} onClick={() => setSpan(k)}>{k[0]!.toUpperCase() + k.slice(1)}</button>
          ))}
        </div>
        <div className="timeline" role="list" aria-label="Línea de tiempo">
          {blocks.map((b) => (
            <button key={b.id} type="button" role="listitem" aria-pressed={b.id === block?.id} className={`goal-${b.goal}`}
              style={{ flex: `0 0 ${(b.weeks / SPANS[span]) * 100}%` }} onClick={() => { setBlockId(b.id); setWeek(null) }}>
              {b.name}<small>{b.weeks} sem</small>
            </button>
          ))}
        </div>
        <p className="muted">
          {totalWeeks} {totalWeeks === 1 ? 'semana' : 'semanas'}{totalWeeks > 0 && ` · del ${shortDate(mondayOf(plan.start_date), true)} al ${shortDate(planEnd(plan, blocks), true)}`}
        </p>
        <button type="button" className="secondary" disabled={busy} onClick={addBlock}>Añadir bloque de entrenamiento</button>
      </section>

      {block && (
        <section className="card" aria-label={`Bloque ${block.name}`}>
          <BlockForm key={block.id} block={block} busy={busy} onSave={(v) => run(async () => {
            await saveBlock(v, block.id)
            if (v.weeks! < block.weeks) {
              for (const s of sessions.filter((x) => x.block_id === block.id && x.week !== null && x.week > v.weeks!)) await deleteSession(s.id)
            }
          })} />
          <div className="row-buttons">
            <button type="button" className="link" disabled={busy || blocks[0] === block} onClick={() => moveBlock(block, -1)}>← Antes</button>
            <button type="button" className="link" disabled={busy || blocks.at(-1) === block} onClick={() => moveBlock(block, 1)}>Después →</button>
            <button type="button" className="link danger" disabled={busy}
              onClick={() => window.confirm(`¿Borrar el bloque de entrenamiento «${block.name}» y sus sesiones?`) && run(() => deleteBlock(block.id))}>Borrar</button>
          </div>

          <div className="chips" role="group" aria-label="Semana">
            <button type="button" aria-pressed={week === null} onClick={() => setWeek(null)}>Semana tipo</button>
            {Array.from({ length: block.weeks }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" aria-pressed={week === n} onClick={() => setWeek(n)}
                aria-label={`Semana ${n}${block.custom_weeks.includes(n) ? ', retocada' : ''}`}>{n}{block.custom_weeks.includes(n) && ' •'}</button>
            ))}
          </div>
          {week !== null && !custom && (
            <p className="muted">La semana {week} sigue la semana tipo.{' '}
              <button type="button" className="link" disabled={busy} onClick={() => retouch(block, week)}>Retocar esta semana</button></p>
          )}
          {custom && (
            <p className="muted">Semana {week} retocada.{' '}
              <button type="button" className="link" disabled={busy} onClick={() => unretouch(block, week!)}>Volver a la semana tipo</button></p>
          )}
          {(week === null || custom) && (
            <ul className="plan-week" aria-label="Días">
              {WEEKDAYS.map((day, wd) => (
                <li key={day}>
                  <span>{day}</span>
                  <div>
                    {shownSessions.filter((s) => s.weekday === wd).map((s) => (
                      <button key={s.id} type="button" className={`session-chip kind-${s.kind}`} onClick={() => setSheet({ id: s.id, weekday: wd })}>
                        {s.title}<small>{SESSION_KINDS[s.kind as keyof typeof SESSION_KINDS]}</small>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="link" aria-label={`Añadir sesión el ${day.toLowerCase()}`} disabled={busy}
                    onClick={() => setSheet({ weekday: wd })}>+</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card" aria-labelledby="copiar-titulo">
        <h2 id="copiar-titulo">Asignar y copiar</h2>
        {group && group.members.length > 0 && (
          <MenuSelect label="Personalizar para" text="Personalizar para…" chosen={[]}
            options={group.members.map((c) => ({ value: c, label: targets.clients.find((x) => x.id === c)?.name ?? 'Cliente' }))}
            onChange={([c]) => c && run(async () => {
              const copy = await copyPlan(plan.id, { client: c })
              await removeFromGroup(group.id, c) // si no, vería el plan del grupo y su copia
              navigate(`/entreno/planes/${copy}`)
            })} />
        )}
        {coach && (
          <MenuSelect label="Asignar una copia a" text="Asignar una copia a…" chosen={[]}
            options={targetOptions.filter((o) => o.value)} onChange={([t]) => t && run(async () => {
              const to = fromTarget(t)
              navigate(`/entreno/planes/${await copyPlan(plan.id, { client: to.client_id ?? undefined, group: to.group_id ?? undefined })}`)
            })} />
        )}
        <p className="muted">Un plan de grupo es el mismo para todos: lo que cambies llega a todos. «Personalizar» hace una copia solo para esa persona y la saca del grupo.</p>
        <button type="button" className="secondary danger" disabled={busy}
          onClick={() => window.confirm(`¿Borrar el plan «${plan.name}»?`) && run(async () => { await deletePlan(plan.id); navigate('/entreno', { replace: true }) })}>
          Borrar plan
        </button>
      </section>

      {sheet && block && (
        <SessionSheet key={sheet.id ?? 'nueva'} detail={detail} blockId={block.id} week={custom ? week : null} weekday={sheet.weekday}
          sessionId={sheet.id} exercises={exercises} onClose={() => setSheet(null)}
          onChanged={(newId) => { if (newId) setSheet({ id: newId, weekday: sheet.weekday }); return reload() }} />
      )}
    </main>
  )
}

function BlockForm({ block, busy, onSave }: { block: PlanBlock; busy: boolean; onSave: (v: Partial<PlanBlock>) => void }) {
  const [v, setV] = useState({ name: block.name, goal: block.goal, weeks: block.weeks })
  const changed = v.name !== block.name || v.goal !== block.goal || v.weeks !== block.weeks
  return (
    <form className="sheet-form" onSubmit={(e) => {
      e.preventDefault()
      if (v.name.trim()) onSave({ ...v, name: v.name.trim(), custom_weeks: block.custom_weeks.filter((w) => w <= v.weeks) })
    }}>
      <label>Nombre<input maxLength={40} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      <label>Objetivo
        <MenuSelect label="Objetivo" chosen={[v.goal]} options={Object.entries(BLOCK_GOALS).map(([value, label]) => ({ value, label }))}
          onChange={([g]) => setV({ ...v, goal: g! })} />
      </label>
      <label>Semanas
        <input type="number" min={1} max={52} value={v.weeks} onChange={(e) => setV({ ...v, weeks: Math.min(52, Math.max(1, Number(e.target.value) || 1)) })} />
      </label>
      {changed && <button type="submit" disabled={busy}>Guardar bloque</button>}
    </form>
  )
}

