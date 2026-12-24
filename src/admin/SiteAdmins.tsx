import { useCallback, useEffect, useState } from 'react'
import { listAdminsOf, removeSiteAdmin } from '../data/siteAdmin.ts'
import { createInviteLink } from '../data/siteInvites.ts'
import { ask } from '../ui/ask.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { Switch } from '../ui/Switch.tsx'

/** Quién lleva un rocódromo, invitar a alguien y quitarlo. Solo para el administrador principal. */
export function SiteAdmins({ site }: { site: { id: string; name: string } }) {
  const [people, setPeople] = useState<{ id: string; name: string }[] | null>(null)
  const [open, setOpen] = useState<'lista' | 'invitar' | null>(null)
  const [withPlan, setWithPlan] = useState(true)
  const [link, setLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const load = useCallback(() => listAdminsOf(site.id).then(setPeople, (e: Error) => setError(e.message)), [site.id])
  useEffect(() => { void load() }, [load])

  function show(next: typeof open) {
    setOpen(next)
    setLink(null)
    setNotice(null)
    setError(null)
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try { await action() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  /** El menú de compartir del móvil; sin él (o si el móvil no lo deja abrir), se copia */
  const share = () => run(async () => {
    const url = link ?? await createInviteLink(site.id, withPlan)
    setLink(url)
    setNotice(null)
    try {
      if (navigator.share) return await navigator.share({ title: `Lleva ${site.name} en Spraywall`, url })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
    await navigator.clipboard.writeText(url).then(() => setNotice('Enlace copiado'), () => setNotice('Mantén pulsado el enlace para copiarlo'))
  })

  if (!people) return error && <p role="alert" className="error">{error}</p>
  return (
    <>
      <ul className="grupo">
        <li>
          <button type="button" className="rowlink" onClick={() => show(people.length ? 'lista' : 'invitar')}>
            <span className="txt">Quién lo lleva<small>{people.map((p) => p.name).join(', ') || 'Nadie todavía'}</small></span>
          </button>
        </li>
      </ul>
      {open === 'lista' && (
        <Sheet title="Quién lo lleva" onClose={() => { if (!busy) show(null) }}>
          <p className="sub">Gestiona las paredes, los códigos y las personas de {site.name}.</p>
          <ul className="grupo">
            {people.map((p) => (
              <li key={p.id}><span className="switch-row"><span className="txt">{p.name}</span>
                <button type="button" className="secondary danger quitar" disabled={busy} aria-label={`Quitar a ${p.name}`} onClick={async () => {
                  if (!await ask(`¿Quitar a ${p.name}? Dejará de gestionar ${site.name}. Su suscripción no cambia.`, 'Quitar')) return
                  void run(async () => { await removeSiteAdmin(site.id, p.id); await load(); show(null) })
                }}>Quitar</button></span></li>
            ))}
          </ul>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={() => show('invitar')}>Invitar a otra persona</button>
            <button type="button" className="link" disabled={busy} onClick={() => show(null)}>Cerrar</button>
          </div>
        </Sheet>
      )}
      {open === 'invitar' && (
        <Sheet title="Invitar a quien lo lleva" onClose={() => { if (!busy) show(null) }}>
          <p className="sub">Un enlace para una sola persona. Al abrirlo crea su cuenta y queda como responsable de {site.name}.</p>
          <ul className="grupo"><Switch label="Activar su suscripción" hint="Administrador de sitio" name="Activar su suscripción" on={withPlan} disabled={busy || link !== null} onClick={() => setWithPlan(!withPlan)} /></ul>
          <p className="muted">Si lo dejas apagado, se la activas tú cuando toque. Quien crea ahora su cuenta entra con la Básica. El enlace caduca en 7 días.</p>
          {link && <p className="enlace">{link}</p>}
          {notice && <p role="status" className="muted">{notice}</p>}
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={share}>Compartir enlace</button>
            <button type="button" className="link" disabled={busy} onClick={() => show(null)}>{link ? 'Cerrar' : 'Cancelar'}</button>
          </div>
        </Sheet>
      )}
    </>
  )
}
