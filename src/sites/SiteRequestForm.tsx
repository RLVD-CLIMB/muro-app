import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PlacePicker } from '../admin/PlacePicker.tsx'
import type { Point } from '../admin/SiteMap.tsx'
import { MAX_REQUEST_PHOTOS, sendSiteRequest } from '../data/siteRequests.ts'
import type { SiteKind } from '../data/sites.ts'
import { requestPhoto, thumbnail } from '../lib/image/requestPhoto.ts'
import { PhotoGrid } from '../ui/PhotoGrid.tsx'
import { Switch } from '../ui/Switch.tsx'
import { PlanNotice } from './PlanNotice.tsx'

type Shot = { id: string; blob: Blob; src: string }
const join = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list.at(-1)}`)

/** Pedir que un rocódromo entre en la app: dónde está y sus fotos. `asks`: si se pregunta quién lo lleva; `lacksPlan`: no podría gestionarlo */
export function SiteRequestForm({ userId, asks, lacksPlan, onSent }: { userId: string; asks: boolean; lacksPlan: boolean; onSent: () => Promise<unknown> }) {
  // El mismo identificador en cada intento: si se corta la conexión, reenviar no crea otra
  const [id] = useState(() => crypto.randomUUID())
  const [name, setName] = useState('')
  const [kind, setKind] = useState<SiteKind>('rocodromo')
  const [place, setPlace] = useState<Point | null>(null)
  const [shots, setShots] = useState<Shot[]>([])
  const [runsIt, setRunsIt] = useState(false)
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const open = useRef<Shot[]>([])
  useEffect(() => { open.current = shots }, [shots])
  useEffect(() => () => open.current.forEach((s) => URL.revokeObjectURL(s.src)), [])

  async function add(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, MAX_REQUEST_PHOTOS - shots.length)
    if (files.length === 0) return
    setReading(true)
    setError(null)
    // De una en una: seis fotos grandes abiertas a la vez agotan la memoria de un iPhone
    for (const file of files) {
      try {
        const blob = await requestPhoto(file)
        setShots((old) => [...old, { id: crypto.randomUUID(), blob, src: URL.createObjectURL(blob) }])
      } catch (e) {
        setError((e as Error).message)
      }
    }
    setReading(false)
  }

  function remove(photo: string) {
    setShots((old) => old.filter((s) => {
      if (s.id === photo) URL.revokeObjectURL(s.src)
      return s.id !== photo
    }))
  }

  const missing = [!name.trim() && 'el nombre', !place && 'la ubicación', shots.length === 0 && 'alguna foto'].filter((x): x is string => Boolean(x))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!place || missing.length || busy || reading) return
    setBusy(true)
    setError(null)
    try {
      await sendSiteRequest({ id, userId, name, kind, lat: place.lat, lng: place.lng, runsIt, thumb: await thumbnail(shots[0]!.blob), photos: shots.map((s) => ({ id: s.id, blob: s.blob })) })
      await onSent()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <label>Nombre<input required maxLength={60} placeholder="Ej. Rocódromo del puerto" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <p className="fieldlbl">Tipo</p>
      <div className="seg" role="group" aria-label="Tipo">
        <button type="button" aria-pressed={kind === 'rocodromo'} onClick={() => setKind('rocodromo')}>Rocódromo</button>
        <button type="button" aria-pressed={kind === 'calle'} onClick={() => setKind('calle')}>Muro callejero</button>
      </div>
      <PlacePicker place={place} onPick={setPlace} onError={setError} />
      <p className="fieldlbl">Fotos de las paredes <span className="muted">(de 1 a {MAX_REQUEST_PHOTOS})</span></p>
      <PhotoGrid label="Fotos de las paredes" photos={shots} onRemove={busy ? undefined : remove}>
        {shots.length < MAX_REQUEST_PHOTOS && (
          <label className="mas" aria-busy={reading || undefined}>
            <span>{reading ? 'Abriendo…' : '+ Añadir'}</span>
            <input type="file" accept="image/*" multiple disabled={reading || busy} aria-label="Añadir fotos" onChange={(e) => { void add(e.target.files); e.target.value = '' }} />
          </label>
        )}
      </PhotoGrid>
      <ul className="guide">
        <li>Una foto por cada cara del muro.</li>
        <li>De frente, lo más lejos posible y con el objetivo normal (1x).</li>
        <li>Sin flash y sin gente delante.</li>
      </ul>
      {asks && (
        <ul className="grupo estado">
          <Switch label="¿Lo llevas tú?" name="¿Lo llevas tú?" hint="Enciéndelo si es tuyo o trabajas allí" on={runsIt} disabled={busy} onClick={() => setRunsIt(!runsIt)} />
        </ul>
      )}
      {lacksPlan && (runsIt || !asks) && <PlanNotice mine={runsIt} />}
      <p className="muted">Lo revisamos antes de publicarlo. Hasta entonces, las fotos solo las ve quien lo revisa.</p>
      {missing.length > 0 && <p className="muted">Te falta: {join(missing)}.</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" disabled={busy || reading || missing.length > 0}>{busy ? 'Enviando…' : 'Enviar a revisión'}</button>
    </form>
  )
}
