import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { answerRequest, deleteQuestionnaire, deleteRequest, listQuestionnaires, listRequests, saveQuestionnaire, sendRequest, type QRequest, type Questionnaire } from '../data/questionnaires.ts'
import { answerText, hasOptions, isAnswered, ourTemplate, problemWith, QUESTION_TYPES, tidy, type Block, type CoachAnswers, type CoachQuestion, type QType } from '../lib/questionnaire.ts'
import type { Question } from '../lib/onboarding.ts'
import { shortDate } from '../lib/training.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { QuestionField } from './QuestionField.tsx'

const message = (e: unknown) => (e instanceof Error ? e.message : 'Algo ha fallado')
const day = (at: string) => shortDate(new Date(at).toLocaleDateString('sv-SE'))
const newQuestion = (): CoachQuestion => ({ id: crypto.randomUUID(), text: '', type: 'texto' })
const count = (blocks: Block[]) => { const n = blocks.reduce((t, b) => t + b.questions.length, 0); return n === 1 ? '1 pregunta' : `${n} preguntas` }

/** Los cuestionarios del entrenador: verlos, crear y editar. */
export function CoachQuestionnaires() {
  const [list, setList] = useState<Questionnaire[]>()
  const [editing, setEditing] = useState<{ id?: string; name: string; blocks: Block[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => listQuestionnaires().then(setList).catch((e) => setError(message(e))), [])
  useEffect(() => { void load() }, [load])

  if (editing) return <Editor start={editing} onClose={() => { setEditing(null); void load() }} />
  return (
    <>
      <div className="nav-top"><BackLink to="/entreno?tab=clientes" label="Clientes" /></div>
      <h1>Cuestionarios</h1>
      <p className="muted page-sub">Uno por cada tipo de persona que entrenes. Se piden desde la ficha del cliente.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {!list && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {list?.map((q) => (
        <button key={q.id} type="button" className="rowlink" onClick={() => setEditing(structuredClone(q))}>
          <span className="txt">{q.name}<small>{count(q.blocks)}</small></span>
        </button>
      ))}
      <h2 className="planes-h">Crear uno nuevo</h2>
      <div className="choices">
        <button type="button" onClick={() => setEditing({ name: '', blocks: ourTemplate() })}>Usar el nuestro de plantilla</button>
        <button type="button" className="secondary" onClick={() => setEditing({ name: '', blocks: [{ title: '', questions: [newQuestion()] }] })}>En blanco</button>
      </div>
    </>
  )
}

function Editor({ start, onClose }: { start: { id?: string; name: string; blocks: Block[] }; onClose: () => void }) {
  const [name, setName] = useState(start.name)
  const [blocks, setBlocks] = useState(start.blocks)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const setBlock = (i: number, b: Partial<Block>) => setBlocks((all) => all.map((x, n) => (n === i ? { ...x, ...b } : x)))
  const setQuestion = (i: number, id: string, patch: Partial<CoachQuestion>) =>
    setBlock(i, { questions: blocks[i]!.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) })
  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    action().then(onClose).catch((e) => { setError(message(e)); setBusy(false) })
  }
  const save = () => {
    const missing = problemWith(name, blocks)
    if (missing) setError(missing)
    else run(() => saveQuestionnaire({ name: name.trim(), blocks: tidy(blocks) }, start.id))
  }
  return (
    <form className="q-editor" onSubmit={(e) => { e.preventDefault(); save() }}>
      <div className="nav-top"><button type="button" className="link" onClick={onClose}>‹ Cuestionarios</button></div>
      <h1>{start.id ? 'Editar cuestionario' : 'Cuestionario nuevo'}</h1>
      <label>Nombre del cuestionario<input maxLength={60} placeholder="Ej. Iniciación" value={name} onChange={(e) => setName(e.target.value)} /></label>
      {blocks.map((b, i) => (
        <fieldset key={b.questions[0]?.id ?? i} className="card">
          <legend className="sr-only">{`Bloque ${i + 1}`}</legend>
          <label>{`Nombre del bloque ${i + 1}`}<input maxLength={40} placeholder="Ej. Tu cuerpo" value={b.title} onChange={(e) => setBlock(i, { title: e.target.value })} /></label>
          {b.questions.map((q) => (
            <div key={q.id} className="q-item">
              <label>Pregunta<textarea rows={2} maxLength={200} value={q.text} onChange={(e) => setQuestion(i, q.id, { text: e.target.value })} /></label>
              <label>Tipo de respuesta
                <MenuSelect label="Tipo de respuesta" chosen={[q.type]} options={Object.entries(QUESTION_TYPES).map(([value, label]) => ({ value, label }))}
                  onChange={([t]) => setQuestion(i, q.id, { type: t as QType })} />
              </label>
              {hasOptions(q.type) && (
                <label>Opciones, una por línea
                  <textarea rows={Math.max(3, (q.options?.length ?? 0) + 1)} value={(q.options ?? []).join('\n')} onChange={(e) => setQuestion(i, q.id, { options: e.target.value.split('\n') })} />
                </label>
              )}
              <button type="button" className="link danger" onClick={() => setBlock(i, { questions: b.questions.filter((x) => x.id !== q.id) })}>Quitar pregunta</button>
            </div>
          ))}
          <button type="button" className="secondary" onClick={() => setBlock(i, { questions: [...b.questions, newQuestion()] })}>+ Añadir pregunta</button>
          <button type="button" className="link danger" onClick={() => { if (window.confirm(`¿Quitar el bloque ${i + 1} y sus preguntas?`)) setBlocks(blocks.filter((_, n) => n !== i)) }}>Quitar bloque</button>
        </fieldset>
      ))}
      <button type="button" className="secondary" onClick={() => setBlocks([...blocks, { title: '', questions: [newQuestion()] }])}>+ Añadir bloque</button>
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" disabled={busy}>Guardar</button>
      {start.id && <button type="button" className="link danger" disabled={busy}
        onClick={() => window.confirm(`¿Borrar «${name}»? Lo ya pedido a tus clientes se conserva.`) && run(() => deleteQuestionnaire(start.id!))}>Borrar cuestionario</button>}
    </form>
  )
}

/** En la ficha del cliente: lo pedido, sus respuestas y pedir otro. */
export function ClientQuestionnaires({ clientId, name }: { clientId: string; name: string }) {
  const [list, setList] = useState<QRequest[]>()
  const [mine, setMine] = useState<Questionnaire[]>([])
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => listRequests(clientId).then(setList).catch((e) => setError(message(e))), [clientId])
  useEffect(() => { void load() }, [load])
  useEffect(() => { listQuestionnaires().then(setMine).catch((e) => setError(message(e))) }, [])
  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    action().then(load).then(() => setAsking(false)).catch((e) => setError(message(e))).finally(() => setBusy(false))
  }
  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      {!list && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {list?.length === 0 && <p className="muted">{`Aún no le has pedido ninguno a ${name}.`}</p>}
      {list?.map((r) => (
        <details key={r.id} className="card q-request" role="group" aria-label={r.name}>
          <summary><strong>{r.name}</strong><small className="muted">{r.answered_at ? `Contestado el ${day(r.answered_at)}` : `Pedido el ${day(r.sent_at)} · sin contestar`}</small></summary>
          {r.answers && r.blocks.map((b) => (
            <section key={b.title}>
              <h3>{b.title}</h3>
              <dl>{b.questions.map((q) => <div key={q.id}><dt>{q.text}</dt><dd>{answerText(q, r.answers!)}</dd></div>)}</dl>
            </section>
          ))}
          <button type="button" className="link danger" disabled={busy} onClick={() => window.confirm(`¿Borrar «${r.name}» y sus respuestas?`) && run(() => deleteRequest(r.id))}>Borrar</button>
        </details>
      ))}
      <button type="button" className="today-go" onClick={() => setAsking(true)}>Pedir un cuestionario</button>
      {asking && (
        <Sheet title="Pedir un cuestionario" onClose={() => setAsking(false)}>
          {mine.length === 0 && <p>Aún no tienes ninguno. <Link to="/entreno?tab=clientes&ver=cuestionarios">Crear uno</Link></p>}
          <div className="choices">
            {mine.map((q) => <button key={q.id} type="button" className="secondary" disabled={busy} onClick={() => run(() => sendRequest(clientId, q))}>{`${q.name} · ${count(q.blocks)}`}</button>)}
          </div>
        </Sheet>
      )}
    </>
  )
}

/** En Entreno del cliente: lo que le han pedido y aún no ha contestado. */
export function PendingQuestionnaires({ me, names }: { me: string; names: Map<string, string> }) {
  const [list, setList] = useState<QRequest[]>([])
  const [open, setOpen] = useState<QRequest | null>(null)
  const load = useCallback(() => listRequests(me).then((all) => setList(all.filter((r) => !r.answered_at))).catch(() => {}), [me])
  useEffect(() => { void load() }, [load])
  const coach = (r: QRequest) => names.get(r.coach_id) ?? 'Tu entrenador'
  return (
    <>
      {list.map((r) => (
        <section key={r.id} className="card q-pending" aria-label={`Cuestionario ${r.name}`}>
          <p><strong>{coach(r)}</strong> te pide que contestes «{r.name}».</p>
          <button type="button" onClick={() => setOpen(r)}>Contestar</button>
        </section>
      ))}
      {open && <Fill request={open} coach={coach(open)} onClose={() => setOpen(null)} onSent={() => { setOpen(null); void load() }} />}
    </>
  )
}

function Fill({ request, coach, onClose, onSent }: { request: QRequest; coach: string; onClose: () => void; onSent: () => void }) {
  // Se guarda en este móvil para poder salir y seguir después
  const key = `cuestionario:${request.id}`
  const [answers, setAnswers] = useState<CoachAnswers>(() => { try { return JSON.parse(localStorage.getItem(key) ?? '{}') as CoachAnswers } catch { return {} } })
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const all = request.blocks.flatMap((b) => b.questions.map((q) => ({ q, block: b.title })))
  const { q, block } = all[step]!
  const last = step === all.length - 1
  const set = (v: number | number[] | string | undefined) => {
    const next = { ...answers }
    if (v === undefined || v === '') delete next[q.id]
    else next[q.id] = v
    setAnswers(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* sin sitio: se sigue sin borrador */ }
  }
  const field = {
    key: q.id, group: 0, text: q.text, why: q.why ?? '', options: q.options ?? [], multi: q.type === 'varias', date: q.type === 'fecha',
    num: q.type === 'numero' ? { min: 0, max: 10000, unit: '' } : undefined,
  } as unknown as Question
  const next = () => {
    if (!last) return setStep(step + 1)
    setBusy(true)
    setError(null)
    answerRequest(request.id, answers).then(() => { localStorage.removeItem(key); onSent() }).catch((e) => { setError(message(e)); setBusy(false) })
  }
  return (
    <Sheet title={request.name} onClose={onClose}>
      <div className="onboarding one">
        {step === 0 && <p className="warn">{`${coach} verá lo que contestes. Puede haber preguntas de salud: contesta solo si quieres compartirlo.`}</p>}
        <progress max={all.length} value={step + 1} aria-label="Pantalla" />
        <p className="muted">{`${step + 1} de ${all.length} · ${block}`}</p>
        {q.type === 'texto' ? (
          <div className="question">
            <h3>{q.text}</h3>
            <textarea rows={4} maxLength={1000} aria-label={q.text} value={(answers[q.id] as string | undefined) ?? ''} onChange={(e) => set(e.target.value)} />
          </div>
        ) : <QuestionField key={q.id} q={field} a={answers as never} onChange={set} />}
        {error && <p role="alert" className="error">{error}</p>}
        <button type="button" className="today-go" disabled={busy || !isAnswered(q, answers)} onClick={next}>{last ? 'Enviar respuestas' : 'Siguiente'}</button>
        {step > 0 && <button type="button" className="link" onClick={() => setStep(step - 1)}>Atrás</button>}
      </div>
    </Sheet>
  )
}
