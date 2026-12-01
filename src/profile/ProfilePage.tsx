import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { MIN_PASSWORD } from '../auth/LoginPage.tsx'
import { listMyAscents, type MyAscent } from '../data/ascents.ts'
import { loadInviteCode, rotateInviteCode, updateDisplayName } from '../data/profiles.ts'
import { supabase } from '../data/supabase.ts'
import { gradeLabel } from '../lib/grades.ts'
import { Progress } from './Progress.tsx'

/** «2026-11-30» → «30/11/2026», sin pasar por Date para que no cambie de día */
const shortDate = (iso: string) => iso.split('-').reverse().join('/')

const MAX_NAME = 40

function DisplayNameForm({ userId, name, onSaved }: { userId: string; name: string; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState(name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    const trimmed = value.trim()
    if (trimmed.length < 1 || trimmed.length > MAX_NAME) {
      setError(`El nombre tiene entre 1 y ${MAX_NAME} letras`)
      return
    }
    setBusy(true)
    try {
      await updateDisplayName(userId, trimmed)
      await onSaved()
      setValue(trimmed)
      setNotice('Nombre guardado')
    } catch {
      setError('No se pudo guardar el nombre')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="perfil-nombre">
      <h2 id="perfil-nombre">Nombre</h2>
      <form onSubmit={save} className="profile-form">
        <label>
          Nombre
          <input type="text" autoComplete="nickname" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <button type="submit" disabled={busy}>Guardar nombre</button>
        {error && <p role="alert" className="error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  )
}

function PasswordForm({ onChanged }: { onChanged: () => Promise<void> }) {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    if (password !== repeat) {
      setError('Las contraseñas no coinciden')
      return
    }
    if (password.length < MIN_PASSWORD) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`)
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      setError('No se pudo cambiar la contraseña. Prueba con otra.')
      return
    }
    setPassword('')
    setRepeat('')
    setNotice('Contraseña cambiada')
    // Quita la obligación de cambiarla, si la había
    await onChanged()
  }

  return (
    <section aria-labelledby="perfil-password">
      <h2 id="perfil-password">Contraseña</h2>
      <form onSubmit={save} className="profile-form">
        <label>
          Contraseña nueva
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label>
          Repite la contraseña
          <input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </label>
        <button type="submit" disabled={busy}>Cambiar contraseña</button>
        {error && <p role="alert" className="error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  )
}

/** Un apartado plegado del perfil, para que no esté todo a la vista. */
function Group({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="group" open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  )
}

function MyAscents({ userId }: { userId: string }) {
  const [rows, setRows] = useState<MyAscent[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    listMyAscents(userId)
      .then((r) => { if (alive) setRows(r) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [userId])

  const status = (
    <>
      {!rows && !failed && <p className="muted" aria-busy="true">Cargando…</p>}
      {failed && <p role="alert" className="error">No se pudieron cargar tus ascensiones</p>}
    </>
  )

  return (
    <>
      <Group title={rows?.length ? `Mis ascensiones (${rows.length})` : 'Mis ascensiones'}>
        {status}
        {rows?.length === 0 && <p className="muted">Aún no has apuntado ninguna ascensión</p>}
        {rows && rows.length > 0 && (
          <ul className="problem-list" aria-label="Mis ascensiones">
            {rows.map((a) => (
              <li key={a.id}>
                <Link className="problem-item" to={`/bloques/${a.problemId}`}>
                  <strong>{a.problemName}</strong>
                  <span className="muted">
                    {shortDate(a.climbedOn)} · ★ {a.stars} · {gradeLabel(a.grade)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Group>
      <Group title="Mi progreso">
        {status}
        {rows && <Progress ascents={rows} />}
      </Group>
    </>
  )
}

/** Solo para el admin: el código se pide a la base únicamente si lo es. */
function InviteCode() {
  const [code, setCode] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    loadInviteCode()
      .then((c) => { if (alive) setCode(c) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [])

  async function copy() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setNotice('Código copiado')
    } catch {
      setNotice('No se pudo copiar; cópialo a mano')
    }
  }

  async function change() {
    if (!window.confirm('¿Cambiar el código? El código actual dejará de valer para entrar.')) return
    setBusy(true)
    try {
      setCode(await rotateInviteCode())
      setNotice('Código cambiado')
      setFailed(false)
    } catch {
      setNotice('No se pudo cambiar el código')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="perfil-invitacion">
      <h2 id="perfil-invitacion">Código de invitación</h2>
      {failed && <p role="alert" className="error">No se pudo leer el código</p>}
      {!failed && code === null && <p className="muted" aria-busy="true">Cargando…</p>}
      {code !== null && <p><code>{code}</code></p>}
      <div className="profile-actions">
        <button type="button" className="secondary" onClick={copy} disabled={!code}>Copiar</button>
        <button type="button" className="secondary" onClick={change} disabled={busy || !code}>Cambiar código</button>
      </div>
      {notice && <p role="status" className="muted">{notice}</p>}
    </section>
  )
}

/** Perfil: nombre, contraseña, mis ascensiones y cerrar sesión. Los admins ven además el código. */
export function ProfilePage() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()

  if (!profile) return null

  async function leave() {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <main className="narrow profile">
      <h1>Perfil</h1>
      {profile.is_admin && <p><Link className="button secondary" to="/admin">Administración</Link></p>}
      {profile.must_change_password && (
        <p role="alert" className="error">
          Estás usando una contraseña provisional. Cámbiala para seguir usando la app.
        </p>
      )}
      <MyAscents userId={profile.id} />
      <Group title="Nombre">
        <DisplayNameForm key={profile.id} userId={profile.id} name={profile.display_name} onSaved={refreshProfile} />
      </Group>
      <Group title="Contraseña" open={profile.must_change_password}>
        <PasswordForm onChanged={refreshProfile} />
      </Group>
      {profile.is_admin && <Group title="Código de invitación"><InviteCode /></Group>}
      <section aria-label="Cuenta">
        <button type="button" className="link" onClick={leave}>Cerrar sesión</button>
      </section>
      <TabBar />
    </main>
  )
}
