import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { createGroup, createSite, listGroups, type SiteGroup, type SiteKind } from '../data/sites.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import type { Point } from './SiteMap.tsx'

const SiteMap = lazy(() => import('./SiteMap.tsx'))
const NEW_GROUP = 'nuevo'

export function SiteNewPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const owner = Boolean(useAuth().profile?.is_owner)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<SiteKind>('rocodromo')
  const [isPrivate, setPrivate] = useState(true)
  const [groups, setGroups] = useState<SiteGroup[]>([])
  const [group, setGroup] = useState(params.get('grupo') ?? '')
  const [newGroup, setNewGroup] = useState('')
  const [place, setPlace] = useState<Point | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { listGroups().then(setGroups, () => {}) }, [])

  function choose(next: SiteKind) {
    setKind(next)
    // Los rocódromos suelen ser privados y los muros de la calle, públicos
    setPrivate(next === 'rocodromo')
  }

  function locate() {
    setError(null)
    if (!navigator.geolocation) return setError('Este dispositivo no da la ubicación')
    navigator.geolocation.getCurrentPosition(
      (p) => setPlace({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError('No se pudo leer la ubicación: revisa el permiso o marca el punto en el mapa'),
      { enableHighAccuracy: true, timeout: 15_000 },
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const groupId = group === NEW_GROUP ? (newGroup.trim() ? await createGroup(newGroup) : null) : group || null
      await createSite({ name, kind, is_private: isPrivate, group_id: groupId, lat: place?.lat ?? null, lng: place?.lng ?? null, ...(owner && { status: 'aprobado' }) })
      void navigate('/admin/paredes')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
      setBusy(false)
    }
  }

  return (
    <main className="narrow sitios">
      <p><Link to="/admin/paredes">← Sitios y paredes</Link></p>
      <h1>Sitio nuevo</h1>
      <form onSubmit={submit}>
        <label>Nombre<input required maxLength={60} placeholder="Ej. Muro del parque" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="seg" role="group" aria-label="Tipo">
          <button type="button" aria-pressed={kind === 'rocodromo'} onClick={() => choose('rocodromo')}>Rocódromo</button>
          <button type="button" aria-pressed={kind === 'calle'} onClick={() => choose('calle')}>Muro callejero</button>
        </div>
        <MenuSelect label="Carpeta" chosen={[group]} onChange={([g]) => setGroup(g ?? '')}
          options={[{ value: '', label: 'Sin carpeta' }, ...groups.map((g) => ({ value: g.id, label: g.name })), { value: NEW_GROUP, label: 'Carpeta nueva…' }]} />
        {group === NEW_GROUP && <label>Nombre de la carpeta<input required maxLength={60} value={newGroup} onChange={(e) => setNewGroup(e.target.value)} /></label>}
        <div className="seg" role="group" aria-label="Quién puede verlo">
          <button type="button" aria-pressed={!isPrivate} onClick={() => setPrivate(false)}>Público</button>
          <button type="button" aria-pressed={isPrivate} onClick={() => setPrivate(true)}>🔒 Privado</button>
        </div>
        <p className="muted">{isPrivate ? 'Privado: hará falta el código de cada pared.' : 'Público: cualquiera lo ve sin código.'}</p>
        <p>Ubicación <span className="muted">(toca el mapa o usa tu posición)</span></p>
        <Suspense fallback={<p className="muted" aria-busy="true">Cargando el mapa…</p>}>
          <SiteMap picked={place} onPick={setPlace} />
        </Suspense>
        <button type="button" className="secondary" onClick={locate}>Usar mi ubicación actual</button>
        {!owner && <p className="muted">Quien administra Spraywall lo revisa antes de publicarlo.</p>}
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" disabled={busy}>{owner ? 'Crear sitio' : 'Enviar a revisión'}</button>
      </form>
      <TabBar />
    </main>
  )
}
