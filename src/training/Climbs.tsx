import { useCallback, useEffect, useState } from 'react'
import { deleteClimbLog, listClimbLogs, saveClimbLog } from '../data/training.ts'
import { CLIMB_KINDS, CLIMB_UNIT, climbGrade, climbSummary, type ClimbItem, type ClimbKind, type ClimbLog } from '../lib/climbing.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { addDays, shortDate } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'

/** Apuntar un día de escalada: no es parte obligatoria del plan, pero cuenta para calcularlo. */
export function ClimbSheet({ today, onClose, onSaved }: { today: string; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<ClimbKind>('bloque')
  const [date, setDate] = useState(today)
  const [place, setPlace] = useState('')
  const [items, setItems] = useState<ClimbItem[]>([{ g: 4, a: 1, s: true }])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (n: number, patch: Partial<ClimbItem>) => setItems(items.map((x, i) => (i === n ? { ...x, ...patch } : x)))
  const one = CLIMB_UNIT[kind][0]

  function save() {
    setBusy(true)
    setError(null)
    saveClimbLog({ date, kind, place: place.trim(), items: items.map((i) => (kind === 'largos' ? { ...i, a: 1 } : { ...i, a: Math.max(1, i.a) })) })
      .then(onSaved)
      .catch(() => { setError('No se pudo guardar'); setBusy(false) })
  }
  return (
    <Sheet title="Apuntar escalada" onClose={onClose}>
      <div className="seg" role="group" aria-label="Qué has hecho">
        {Object.entries(CLIMB_KINDS).map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k as ClimbKind)}>{label}</button>)}
      </div>
      <div className="sheet-form">
        <div className="chips" role="group" aria-label="Cuándo">
          {[['Hoy', today], ['Ayer', addDays(today, -1)]].map(([label, d]) => <button key={label} type="button" aria-pressed={date === d} onClick={() => setDate(d!)}>{label}</button>)}
        </div>
        <label>Día<input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} /></label>
        <label>Dónde<input maxLength={80} placeholder="Albarracín, Ogoño, Urduliz…" value={place} onChange={(e) => setPlace(e.target.value)} /></label>
      </div>
      <ol className="climb-items">
        {items.map((item, n) => (
          <li key={n}>
            <span className="muted">{`${one[0]!.toUpperCase()}${one.slice(1)} ${n + 1}`}</span>
            <MenuSelect label={`Grado ${n + 1}`} chosen={[String(item.g)]} options={FONT_GRADES.map((_, g) => ({ value: String(g), label: climbGrade(kind, g) }))}
              onChange={([g]) => g && set(n, { g: Number(g) })} />
            {kind !== 'largos' && (
              <>
                <label>Pegues<input type="number" inputMode="numeric" min={1} max={99} aria-label={`Pegues ${n + 1}`} value={item.a || ''}
                  onChange={(e) => set(n, { a: Math.min(99, Number(e.target.value)) })} /></label>
                <button type="button" className="pill" aria-pressed={item.s} aria-label={`Salió ${n + 1}`} onClick={() => set(n, { s: !item.s })}>{item.s ? 'Salió ✓' : 'No salió'}</button>
              </>
            )}
            {items.length > 1 && <button type="button" className="link" aria-label={`Quitar ${n + 1}`} onClick={() => setItems(items.filter((_, i) => i !== n))}>×</button>}
          </li>
        ))}
      </ol>
      <button type="button" className="ghost" disabled={items.length >= 100} onClick={() => setItems([...items, { ...items.at(-1)! }])}>{`+ Añadir ${one}`}</button>
      {error && <p role="alert" className="error">{error}</p>}
      <button type="button" className="big-button" disabled={busy} onClick={save}>Guardar</button>
    </Sheet>
  )
}

/** Los días de escalada apuntados. Con `readOnly` los mira el entrenador. */
export function ClimbList({ clientId, today, readOnly }: { clientId: string; today: string; readOnly?: boolean }) {
  const [list, setList] = useState<ClimbLog[]>([])
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => { listClimbLogs(clientId).then(setList).catch(() => setError('No se pudo cargar la escalada')) }, [clientId])
  useEffect(() => { load() }, [load])
  return (
    <section className="climbs" aria-label="Escalada">
      <h3>Escalada</h3>
      {!readOnly && <button type="button" className="ghost" onClick={() => setAdding(true)}>+ Apuntar escalada</button>}
      {error && <p role="alert" className="error">{error}</p>}
      {list.length === 0 && <p className="muted">Aún no hay días de escalada apuntados.</p>}
      <ul className="rows">
        {list.slice(0, 20).map((l) => (
          <li key={l.id} className="climb-day">
            <span><b>{`${CLIMB_KINDS[l.kind]}${l.place ? ` · ${l.place}` : ''}`}</b><small>{`${shortDate(l.date)} · ${climbSummary(l)}`}</small></span>
            {!readOnly && <button type="button" className="link" aria-label={`Borrar escalada del ${shortDate(l.date)}`}
              onClick={() => { if (window.confirm('¿Borrar este día de escalada?')) deleteClimbLog(l.id).then(load).catch(() => setError('No se pudo borrar')) }}>×</button>}
          </li>
        ))}
      </ul>
      {adding && <ClimbSheet today={today} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load() }} />}
    </section>
  )
}
