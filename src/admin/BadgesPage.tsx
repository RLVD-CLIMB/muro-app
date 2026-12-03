import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { createBadgeDef, deleteBadgeDef, listBadgeDefs, updateBadgeDef } from '../data/badges.ts'
import { BADGE_KINDS, badgeName, DEFAULT_BADGES, KINDS, type BadgeDef, type BadgeKind } from '../lib/badges.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { MenuSelect } from '../ui/MenuSelect.tsx'

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

const detail = (d: BadgeDef) => `${KINDS[d.kind].text}: ${d.grade !== undefined ? `${FONT_GRADES[d.grade]}${d.kind === 'dificiles' ? ` · ${d.target}` : ''}` : d.target}`

/** Administración → Insignias: todas las del grupo, para verlas, crearlas, editarlas y borrarlas. */
export function BadgesPage() {
  const [defs, setDefs] = useState<BadgeDef[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Si se está editando una, su identificador; si no, se crea una nueva
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('')
  const [kind, setKind] = useState<BadgeKind>('bloques')
  const [target, setTarget] = useState('10')
  const [grade, setGrade] = useState(10)

  const load = () => listBadgeDefs().then(setDefs).catch((e) => setError(message(e, 'No se pudieron leer las insignias')))
  useEffect(() => { void load() }, [])

  // Mientras el nombre sea el que sale de la regla (o esté vacío), sigue a la regla al cambiarla
  const autoName = (k: BadgeKind, t: string, g: number) => KINDS[k].name({ id: '', icon: '', kind: k, target: Math.floor(Number(t)) || 0, grade: g })
  const follow = (k: BadgeKind, t: string, g: number) => {
    if (!name.trim() || name === autoName(kind, target, grade)) setName(autoName(k, t, g))
  }

  const reset = () => { setEditing(null); setName(''); setIcon(''); setKind('bloques'); setTarget('10'); setGrade(10) }
  function edit(d: BadgeDef) {
    setError(null)
    setEditing(d.id)
    setName(badgeName(d))
    setIcon(d.icon)
    setKind(d.kind)
    setTarget(String(d.target))
    setGrade(d.grade ?? 10)
    document.getElementById('insignia-formulario')?.scrollIntoView?.({ behavior: 'smooth' })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const n = Math.floor(Number(target))
    if (!name.trim() || !icon.trim()) return setError('Ponle un nombre y un símbolo')
    // «Primer bloque de un grado» no lleva número: basta con uno
    const count = kind === 'grado' ? 1 : n
    if (!(count >= 1 && count <= 1000)) return setError('El número va de 1 a 1000')
    setBusy(true)
    try {
      const def = { name: name.trim(), icon: icon.trim(), kind, target: count, ...(KINDS[kind].needsGrade ? { grade } : {}) }
      if (editing) await updateBadgeDef(editing, def)
      else await createBadgeDef(def)
      reset()
      await load()
    } catch (err) {
      setError(message(err, 'No se pudo guardar la insignia'))
    } finally {
      setBusy(false)
    }
  }

  async function remove(def: BadgeDef) {
    if (!window.confirm(`¿Borrar la insignia «${badgeName(def)}»? Dejará de salir a todos.`)) return
    setBusy(true)
    setError(null)
    try {
      await deleteBadgeDef(def.id)
      if (editing === def.id) reset()
      await load()
    } catch (err) {
      setError(message(err, 'No se pudo borrar la insignia'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="narrow">
      <p><Link to="/admin">← Administración</Link></p>
      <h1>Insignias</h1>
      {error && <p role="alert" className="error">{error}</p>}
      <section aria-labelledby="insignias-todas">
        <h2 id="insignias-todas">Todas las insignias</h2>
        {defs === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}
        {defs?.length === 0 && (
          <p className="muted">Todavía no hay ninguna guardada: mientras tanto salen {DEFAULT_BADGES.map(badgeName).join(', ')}.</p>
        )}
        {defs && defs.length > 0 && (
          <ul className="problem-list" aria-label="Insignias">
            {defs.map((d) => (
              <li key={d.id} className="badge-row">
                <span aria-hidden="true" className="badge-icon">{d.icon}</span>
                <span><strong>{badgeName(d)}</strong><span className="muted">{detail(d)}</span></span>
                <button type="button" className="link" disabled={busy} onClick={() => edit(d)} aria-label={`Editar ${badgeName(d)}`}>Editar</button>
                <button type="button" className="link danger" disabled={busy} onClick={() => remove(d)} aria-label={`Borrar ${badgeName(d)}`}>Borrar</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="insignia-formulario">
        <h2 id="insignia-formulario">{editing ? 'Editar insignia' : 'Nueva insignia'}</h2>
        <form onSubmit={save} className="card" noValidate>
          <label>Nombre<input type="text" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} placeholder="Constante" /></label>
          <label>Símbolo<input type="text" maxLength={8} value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="💪" /></label>
          <label>Qué mide
            <MenuSelect label="Qué mide" chosen={[kind]} options={BADGE_KINDS.map((k) => ({ value: k, label: KINDS[k].text }))}
              onChange={([v]) => { follow(v as BadgeKind, target, grade); setKind(v as BadgeKind) }} />
          </label>
          {KINDS[kind].needsGrade && (
            <label>Grado
              <MenuSelect label="Grado" chosen={[String(grade)]} options={FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))}
                onChange={([v]) => { follow(kind, target, Number(v)); setGrade(Number(v)) }} />
            </label>
          )}
          {KINDS[kind].needsGrade && (
            <p className="muted">Se consigue al hacer un bloque de ese grado o de uno mayor. Puedes crear una por cada grado: se acumulan.</p>
          )}
          {kind !== 'grado' && (
            <label>Cuántos<input type="number" inputMode="numeric" min={1} max={1000} value={target} onChange={(e) => { follow(kind, e.target.value, grade); setTarget(e.target.value) }} /></label>
          )}
          <button type="submit" disabled={busy}>{editing ? 'Guardar cambios' : 'Crear insignia'}</button>
          {editing && <button type="button" className="link" onClick={reset}>Cancelar</button>}
        </form>
      </section>
      <TabBar />
    </main>
  )
}
