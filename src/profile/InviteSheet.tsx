import { useEffect, useRef, useState, type ReactNode } from 'react'
import { plain } from '../admin/userSearch.ts'
import { createAppInviteLink, inviteSites, type InviteSite } from '../data/appInvites.ts'
import { codeRequired } from '../data/profiles.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { toast } from '../ui/toast.ts'

const line = (d: string, size = 26) => <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: size, height: size }} className="trazo"><path d={d} /></svg>
const WHATSAPP = (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="34" height="34">
    <path fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" d="M3 21l1.3-4.6A9 9 0 1 1 7.6 19.7z" />
    <path fill="#fff" d="M8.6 7.6c.3-.3.9-.4 1.2 0l1.1 2.4c.1.3-.5 1-.8 1.3.8 1.6 2 2.7 3.6 3.5.4-.3.9-1.2 1.3-1.1l2.3 1.1c.3.2.2 1.3-.5 1.9-.8.8-2 .9-3.1.5-3.2-1-5.5-3.4-6.3-6-.3-1.2.3-2.8 1.2-3.6z" />
  </svg>
)
const GMAIL = (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="30" height="30" fill="none" strokeWidth="3.2">
    <path stroke="#4285f4" d="M3.6 19V8" /><path stroke="#34a853" d="M20.4 19V8" /><path stroke="#ea4335" d="M3.6 7l8.4 6.3L20.4 7" /><path stroke="#c5221f" d="M3.6 9V6.5" /><path stroke="#fbbc04" d="M20.4 9V6.5" />
  </svg>
)

function Channel({ name, tone, href, onClick, children }: { name: string; tone?: string; href?: string; onClick?: () => void; children: ReactNode }) {
  const inside = <><span className={tone ? `redondo ${tone}` : 'redondo'}>{children}</span>{name}</>
  if (onClick) return <button type="button" className="canal" disabled={!href} onClick={onClick}>{inside}</button>
  // Sin enlace todavía, ni se abre ni se puede tocar
  return <a className="canal" href={href} aria-disabled={!href || undefined} target={href?.startsWith('http') ? '_blank' : undefined} rel="noreferrer">{inside}</a>
}

/** Invitar a la app. Quien lleva algún rocódromo elige antes si es a la app o a uno de ellos. */
export function InviteSheet({ onClose }: { onClose: () => void }) {
  const [sites, setSites] = useState<InviteSite[] | null>(null)
  /** Sin elegir, `undefined`; a la app, `null` */
  const [to, setTo] = useState<InviteSite | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { inviteSites().then(setSites, (e: Error) => setError(e.message)) }, [])

  const [search, setSearch] = useState('')
  const shown = sites?.filter((s) => plain(s.name).includes(plain(search.trim()))) ?? []

  const choosing = to === undefined && sites?.length !== 0
  return (
    <Sheet title={to ? `Invitar a ${to.name}` : choosing && sites ? '¿A qué invitas?' : 'Invitar a la app'} onClose={onClose}
      onBack={choosing || !sites?.length ? undefined : () => setTo(undefined)} backLabel="Elegir otra cosa">
      {error && <p role="alert" className="error">{error}</p>}
      {!error && !sites && <p className="muted" aria-busy="true">Cargando…</p>}
      {!choosing && <InviteLink site={to ?? null} />}
      {choosing && sites && (
        <>
          <ul className="grupo">
            <li><button type="button" className="rowlink" onClick={() => setTo(null)}><span className="txt">La app<small>Sin acceso a ninguna pared privada</small></span></button></li>
          </ul>
          <p className="fieldlbl">Un rocódromo, con acceso a sus paredes</p>
          {sites.length > 1 && <input type="search" className="buscar" aria-label="Buscar rocódromo" placeholder={`Buscar entre ${sites.length} rocódromos`} value={search} onChange={(e) => setSearch(e.target.value)} />}
          <ul className={sites.length > 4 ? 'grupo rocos muchos' : 'grupo rocos'} aria-label="Rocódromos">
            {shown.map((s) => (
              <li key={s.id}><button type="button" className="rowlink" onClick={() => setTo(s)}><span className="txt">{s.name}</span></button></li>
            ))}
            {shown.length === 0 && <li className="muted">Ningún rocódromo con ese nombre.</li>}
          </ul>
        </>
      )}
      <div className="sheet-actions"><button type="button" className="link" onClick={onClose}>Cancelar</button></div>
    </Sheet>
  )
}

/** El enlace se pide al abrir: en iPhone, copiar y compartir fallan si hay una espera después del toque. */
function InviteLink({ site }: { site: InviteSite | null }) {
  const [url, setUrl] = useState<string | null>(null)
  const [needsCode, setNeedsCode] = useState(true)
  useEffect(() => { codeRequired().then(setNeedsCode, () => {}) }, [])
  const [error, setError] = useState<string | null>(null)
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    createAppInviteLink(site?.id).then(setUrl, (e: Error) => setError(e.message))
  }, [site])

  const title = site ? '🧗 Nuestro muro. Nuestros bloques. Solo faltas tú. 🔥' : '👀 Deja de mirar el muro. Escálalo. 🧗🔥'
  const message = `${title}\n${site ? `Entra en ${site.name} ` : ''}👉 `
  const text = url && message + url
  const to = (make: (body: string, subject: string) => string) => (text ? make(encodeURIComponent(text), encodeURIComponent(title)) : undefined)
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent)
  const copy = () => navigator.clipboard.writeText(text!).then(() => toast('Enlace copiado'), () => setError('No se pudo copiar. Usa otro botón'))
  const more = () => navigator.share({ text: text! }).catch(() => {})

  return (
    <>
      <p className="sub">{site ? 'Con una cuenta gratuita entra en sus paredes. Sin ella puede ver la app, pero no las privadas.' : 'Le llega un enlace para crear su cuenta o ver la app sin ella.'} Vale para una persona y caduca en 7 días.</p>
      {needsCode && <p className="sub">También necesitará el código de invitación, que da quien administra la app.</p>}
      <p className="enlace muestra">{message}spraywall…/invitacion</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="canales">
        <Channel name="WhatsApp" tone="wa" href={to((b) => `https://wa.me/?text=${b}`)}>{WHATSAPP}</Channel>
        <Channel name="Gmail" tone="gm" href={to((b, s) => (ios ? `googlegmail:///co?subject=${s}&body=${b}` : `https://mail.google.com/mail/?view=cm&fs=1&su=${s}&body=${b}`))}>{GMAIL}</Channel>
        <Channel name="Email" href={to((b, s) => `mailto:?subject=${s}&body=${b}`)}>{line('M3 6h18v12H3zM3 7l9 7 9-7')}</Channel>
        <Channel name="Copiar" href={url ?? undefined} onClick={copy}>{line('M9 9h11v11H9zM5 15H4V4h11v1')}</Channel>
        {'share' in navigator && <Channel name="Más" href={url ?? undefined} onClick={more}>{line('M5 12h.01M12 12h.01M19 12h.01', 30)}</Channel>}
      </div>
    </>
  )
}
