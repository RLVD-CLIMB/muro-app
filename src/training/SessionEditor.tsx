import { useEffect, useRef, useState } from 'react'
import {
  deleteSession, deleteSessionExercise, listExerciseLogs, listUsedExercises, saveSession, saveSessionExercise,
  type Exercise, type ExerciseLog, type PlanDetail, type SessionExercise,
} from '../data/training.ts'
import { startNumbers } from '../lib/numbers.ts'
import { hueOf, kindLabel, orderWarnings, placeAt, prescriptionText, SESSION_KINDS, SESSION_SECTIONS, sortBySection, WEEKDAYS, type PlanBlock } from '../lib/training.ts'
import { ask } from '../ui/ask.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { useBackable } from '../ui/useBackable.ts'
import { useOwnScroll } from '../ui/useOwnScroll.ts'
import { Miniature } from './anim/Miniature.tsx'
import { copyTo, nextSpot } from './editWeek.ts'
import { ExerciseNumbers, type Next } from './ExerciseNumbers.tsx'
import { ExercisePicker } from './ExercisePicker.tsx'
import { Icon } from './icons.tsx'
import { KindIcon, kindProps } from './kinds.tsx'
import { useLeaving } from './useLeaving.ts'
import { useSortable } from './useSortable.ts'

type Session = PlanDetail['sessions'][number]
type SessionPatch = Partial<Pick<Session, 'title' | 'kind' | 'weekday' | 'position' | 'notes'>>

const why = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo guardar')
/** El título sigue al tipo mientras no lo haya escrito el entrenador. */
const autoTitle = (t: string) => Object.values<string>(SESSION_KINDS).includes(t) || t === kindLabel('color-0')
/** «martes», «martes y al viernes», «lunes, al martes y al viernes». */
const dayList = (days: number[]) => days.map((d) => WEEKDAYS[d]!.toLowerCase()).join(', al ').replace(/, al ([^,]*)$/, ' y al $1')

/** Una sesión del plan por dentro, para quien la prepara. Todo se guarda al momento. */
export function SessionEditor({ detail, block, sessionId, me, exercises, person, onBack, onExercise, onChanged, onView, viewLabel }: {
  detail: PlanDetail; block: PlanBlock; sessionId: string; me: string; exercises: Exercise[]
  /** De quién es el plan: null si es una plantilla o de un grupo; sin nombre, uno mismo */
  person: { id: string; name: string | null } | null
  onBack: () => void
  /** Un ejercicio recién creado, para la lista de quien la abre */
  onExercise: (x: Exercise) => void
  onChanged: () => Promise<unknown>
  /** Verla como el cliente */
  onView?: () => void; viewLabel?: string
}) {
  const stored = detail.sessions.find((s) => s.id === sessionId)!
  const [patch, setPatch] = useState<SessionPatch>({}) // lo elegido, a la vista antes de que conteste la base
  const session = { ...stored, ...patch }
  const [moved, setMoved] = useState<SessionExercise[] | null>(null) // el orden nuevo mientras se guarda
  const list = moved ?? sortBySection(detail.exercises.filter((e) => e.session_id === sessionId))
  const byId = new Map(exercises.map((x) => [x.id, x]))
  const [sheet, openSheet] = useBackable('hoja') // 'anadir', 'copiar', 'menu' o 'e:<ejercicio de la sesión>'
  const [again, setAgain] = useState<{ value: SessionExercise; error: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [habitual, setHabitual] = useState<string[]>([])
  const [marks, setMarks] = useState<ExerciseLog[]>()
  const alive = useRef(true)

  const personId = person?.id
  useEffect(() => { listUsedExercises().then(setHabitual).catch(() => {}) }, [])
  useEffect(() => { if (personId) listExerciseLogs(personId).then(setMarks).catch(() => {}) }, [personId])
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useOwnScroll()

  const working = useRef<Promise<void> | null>(null)
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    if (working.current) return false // dos toques seguidos hacen una sola cosa
    let end = () => {}
    working.current = new Promise((r) => { end = r })
    setBusy(true)
    setError(null)
    setSaid(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(why(e))
      return false
    } finally {
      working.current = null
      end()
      setBusy(false)
    }
  }

  const save = async (v: SessionPatch) => {
    setPatch((p) => ({ ...p, ...v }))
    while (working.current) await working.current // no se descarta: espera a lo que se esté guardando
    await run(async () => { await saveSession(v, sessionId); await onChanged() })
    // Lo elegido después sigue a la vista hasta que se guarde
    setPatch((p) => Object.fromEntries(Object.entries(p).filter(([k, x]) => x !== v[k as keyof SessionPatch])))
  }
  const setKind = (kind: string) => save({ kind, ...(autoTitle(session.title) ? { title: kindLabel(kind) } : {}) })

  // ── Ejercicios
  const canRise = stored.week === null && block.weeks > 1
  const editing = sheet?.startsWith('e:') ? list.find((e) => e.id === sheet.slice(2)) : undefined
  /** La última vez que sale en el plan, para entrar con esos números */
  const lastUse = (id: string) => {
    const at = new Map(detail.sessions.map((s) => [s.id, detail.blocks.findIndex((b) => b.id === s.block_id) * 10 + s.weekday]))
    return detail.exercises.filter((e) => e.exercise_id === id).sort((a, b) => at.get(a.session_id)! - at.get(b.session_id)!).at(-1)
  }
  const add = (x: Exercise) => run(async () => {
    const numbers = startNumbers(x, lastUse(x.id))
    const row = await saveSessionExercise({
      session_id: sessionId, exercise_id: x.id, position: Math.max(-1, ...list.map((e) => e.position)) + 1,
      section: x.category === 'calentamiento' ? 'calentamiento' : 'principal', ...numbers, ...(numbers.load_step && !canRise ? { load_step: null } : {}),
    })
    await onChanged()
    if (alive.current) openSheet(`e:${row.id}`)
  })
  const move = async (from: number, to: number) => {
    const changes = placeAt(list, from, to)
    if (!changes.length || working.current) return
    const next = new Map(changes.map((c) => [c.id, c]))
    setMoved(sortBySection(list.map((e) => ({ ...e, ...next.get(e.id) }))))
    const ok = await run(async () => {
      for (const { id, ...v } of changes) await saveSessionExercise(v, id)
      await onChanged()
    })
    if (!ok) await onChanged().catch(() => {}) // a medias: que se vea cómo ha quedado
    setMoved(null)
  }
  async function numbersDone(old: SessionExercise, v: SessionExercise, next: Next) {
    if (next === 'quitar') await deleteSessionExercise(old.id)
    else {
      const changed = Object.fromEntries(Object.entries(v).filter(([k, x]) => (x ?? null) !== (old[k as keyof SessionExercise] ?? null)))
      if (Object.keys(changed).length) await saveSessionExercise(changed, old.id)
      const at = list.findIndex((e) => e.id === old.id), by = next === 'subir' ? -1 : next === 'bajar' ? 1 : 0
      for (const { id, ...place } of placeAt(list, at, at + by)) await saveSessionExercise(place, id)
    }
    if (v !== old || !['cerrar', 'otro'].includes(next)) await onChanged()
    setAgain(null)
    setError(null)
    if (alive.current) openSheet(next === 'otro' ? 'anadir' : null)
  }
  const { held, grab, styleOf } = useSortable((from, to) => void move(from, to))
  // Al cambiar de sitio con el teclado, el foco sigue en la misma asa
  const focused = useRef<string | null>(null)
  const handles = useRef(new Map<string, HTMLButtonElement>())
  const order = list.map((e) => e.id).join()
  useEffect(() => { if (focused.current) handles.current.get(focused.current)?.focus() }, [order])

  const hue = hueOf(session.kind)
  // Los objetivos propios que ya usa este plan se pueden volver a elegir
  const own = new Map([...detail.sessions, session].filter((s) => hueOf(s.kind) != null).map((s) => [`${s.kind}|${s.title}`, s]))
  const warnings = orderWarnings(list.flatMap((e) => byId.get(e.exercise_id) ?? []))

  return (
    <div className="preview">
      <div className="nav-top">
        <button type="button" className="back-nav" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Plan</button>
        <button type="button" className="icon-btn" aria-label="Más opciones de la sesión" onClick={() => openSheet('menu')}>⋯</button>
      </div>
      <h2 className="preview-title">{session.title}</h2>
      <p className="saved" role="status">{busy ? 'Guardando…' : error ? 'Sin guardar' : said ?? '✓ Guardado'}</p>
      {error && !sheet && <p role="alert" className="error">{error}</p>}
      <div className="for-row">
        <MenuSelect label="Tipo" chosen={[hue == null ? session.kind : `${session.kind}|${session.title}`]}
          options={[...Object.entries(SESSION_KINDS).map(([value, label]) => ({ value, label })), ...[...own].map(([value, s]) => ({ value, label: s.title })), { value: 'propio', label: 'Objetivo propio…' }]}
          onChange={([k]) => {
            const used = own.get(k!)
            if (used) return void save({ kind: used.kind, title: used.title })
            void setKind(k === 'propio' ? 'color-330' : k!)
            if (k === 'propio') openSheet('menu')
          }} />
        <span>el</span>
        <MenuSelect label="Día" chosen={[String(session.weekday)]} options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))}
          onChange={([d]) => { if (Number(d) !== session.weekday) void save({ weekday: Number(d), position: nextSpot(detail, block.id, stored.week, Number(d)) }) }} />
      </div>
      {warnings.map((w) => <p key={w} className="warn">Consejo: {w}</p>)}

      {list.length === 0 ? <div className="empty"><p>Esta sesión aún no tiene ejercicios.</p></div> : (
        <ol className={`rows ex-rows editar${held === null ? '' : ' moviendo'}`} aria-label="Ejercicios">
          {list.map((e, i) => {
            const x = byId.get(e.exercise_id)
            const sec = e.section ?? 'principal'
            const heading = sec !== (list[i - 1] ? list[i - 1]!.section ?? 'principal' : '') && (sec !== 'principal' || i > 0)
            const name = x?.name ?? 'Ejercicio'
            return (
              <li key={e.id} className={held === i ? 'cogida' : undefined} style={styleOf(i)}>
                <button type="button" className="row" disabled={!x} onClick={() => openSheet(`e:${e.id}`)}>
                  <Miniature name={x?.name} category={x?.category} />
                  <span className="row-txt">
                    {heading && <small className="section-title">{SESSION_SECTIONS[sec as keyof typeof SESSION_SECTIONS] ?? sec}</small>}
                    <b>{name}</b>
                    <small>{prescriptionText(e) || e.notes || 'Sin números'}</small>
                  </span>
                </button>
                <button type="button" className="asa" aria-label={`Cambiar de sitio ${name}`} disabled={list.length < 2}
                  ref={(el) => { if (el) handles.current.set(e.id, el); else handles.current.delete(e.id) }}
                  onPointerDown={busy ? undefined : grab(i)} onBlur={() => { focused.current = null }}
                  onKeyDown={(k) => {
                    const by = k.key === 'ArrowUp' ? -1 : k.key === 'ArrowDown' ? 1 : 0
                    if (!by) return
                    k.preventDefault()
                    focused.current = e.id
                    void move(i, i + by)
                  }}><Icon name="asa" /></button>
              </li>
            )
          })}
        </ol>
      )}
      <button type="button" className="big-button" aria-label="Añadir ejercicio" onClick={() => { setError(null); openSheet('anadir') }}>+ Añadir ejercicio</button>
      {list.length > 0 && (
        <div className="par">
          <button type="button" className="secondary" onClick={() => openSheet('copiar')}><Icon name="copia" />Copiar a otro día</button>
          {onView && <button type="button" className="secondary" onClick={onView}><Icon name="ojo" />{viewLabel}</button>}
        </div>
      )}

      {sheet === 'anadir' && (
        <ExercisePicker me={me} exercises={exercises} habitual={habitual} busy={busy} error={error} onPick={(x) => void add(x)}
          onCreated={(x) => { onExercise(x); void add(x) }} onClose={() => openSheet(null)} />
      )}
      {editing && byId.get(editing.exercise_id) && (
        <ExerciseNumbers key={`${editing.id}${again ? '-otra' : ''}`} value={editing} exercise={byId.get(editing.exercise_id)!} exercises={exercises}
          weeks={canRise ? Array.from({ length: block.weeks }, (_, i) => ({ n: i + 1, own: block.custom_weeks.includes(i + 1) })) : null} phase={block.name}
          person={person && marks ? { name: person.name, marks } : null} again={again} onDone={(v, next) => numbersDone(editing, v, next)}
          onLost={(value, error) => { if (alive.current) { setAgain({ value, error }); openSheet(`e:${editing.id}`) } }} />
      )}
      {sheet === 'copiar' && (
        <CopySheet session={session} blocks={detail.blocks} block={block} busy={busy} error={error} onClose={() => openSheet(null)}
          onCopy={(days, to) => run(async () => {
            await copyTo(detail, stored, days, to, to.id === block.id ? stored.week : null)
            await onChanged()
          }).then((ok) => {
            if (!ok) return
            setSaid(`Copiada al ${dayList(days)}${to.id === block.id ? '' : ` de ${to.name}`}`)
            openSheet(null)
          })} />
      )}
      {sheet === 'menu' && (
        <SessionMenu session={session} onClose={() => openSheet(null)} onSave={(v) => void save(v)}
          onDelete={async () => {
            if (!await ask(`¿Borrar «${session.title}» y sus ejercicios?`, 'Borrar sesión')) return false
            // Al faltar la sesión, quien la abrió vuelve al plan
            if (!await run(() => deleteSession(sessionId))) return false
            openSheet(null)
            await onChanged().catch(() => {})
            return true
          }} />
      )}
    </div>
  )
}

/** Copiar una sesión a uno o varios días, de esta fase o de otra. */
function CopySheet({ session, blocks, block, busy, error, onCopy, onClose }: {
  session: Session; blocks: PlanBlock[]; block: PlanBlock; busy: boolean; error: string | null; onCopy: (days: number[], to: PlanBlock) => void; onClose: () => void
}) {
  const [days, setDays] = useState<number[]>([])
  const [to, setTo] = useState(block)
  return (
    <Sheet title={`Copiar «${session.title}»`} onClose={onClose}>
      <p className="sub">Se copia con sus ejercicios. Si ese día ya hay una sesión, se queda y esta va detrás.</p>
      <h3 className="fieldlbl">Al día</h3>
      <div className="chips44" role="group" aria-label="Al día">
        {WEEKDAYS.map((d, i) => <button key={d} type="button" aria-pressed={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}>{d}</button>)}
      </div>
      {blocks.length > 1 && (
        <>
          <h3 className="fieldlbl">De la fase</h3>
          <div className="chips44" role="group" aria-label="De la fase">
            {blocks.map((b) => <button key={b.id} type="button" aria-pressed={b.id === to.id} onClick={() => setTo(b)}>{b.name}</button>)}
          </div>
        </>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" disabled={busy || !days.length} onClick={() => onCopy(days, to)}>{days.length ? `Copiar al ${dayList(days)}` : 'Elige un día'}</button>
        <button type="button" className="link" onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}

/** Lo que se cambia poco: el nombre, la nota, el color de un objetivo propio y borrarla. Se guarda al cerrar. */
function SessionMenu({ session, onSave, onDelete, onClose }: { session: Session; onSave: (v: SessionPatch) => void; onDelete: () => Promise<boolean>; onClose: () => void }) {
  const [v, setV] = useState({ title: session.title, notes: session.notes ?? '', kind: session.kind })
  const hue = hueOf(v.kind)
  const gone = useRef(false)
  // Por donde se cierre (el botón, arrastrando o con el gesto), se guarda una vez
  useLeaving(() => {
    const next = { title: v.title.trim() || kindLabel(v.kind), notes: v.notes.trim(), kind: v.kind }
    if (!gone.current && (next.title !== session.title || next.notes !== (session.notes ?? '') || next.kind !== session.kind)) onSave(next)
  })
  return (
    <Sheet title="Esta sesión" onClose={onClose}>
      <div className="sheet-form">
        <label>Nombre<input maxLength={60} placeholder={kindLabel(v.kind)} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
        {hue != null && (
          <>
            <label>Color<input type="range" className="hue" min={0} max={345} step={15} value={hue} onChange={(e) => setV({ ...v, kind: `color-${e.target.value}` })} /></label>
            <p className="goal-preview" {...kindProps(v.kind)}><KindIcon kind={v.kind} /> Así se verá en el plan</p>
          </>
        )}
        <label>Nota para quien la hace<textarea rows={3} maxLength={2000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></label>
      </div>
      <div className="sheet-actions">
        <button type="button" onClick={onClose}>Listo</button>
        <button type="button" className="link danger" onClick={async () => { gone.current = true; gone.current = await onDelete() }}>Borrar sesión…</button>
      </div>
    </Sheet>
  )
}
