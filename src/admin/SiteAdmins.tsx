import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listMembers, type Member } from '../data/members.ts'
import { changeSiteAdmins, listAdminsOf } from '../data/siteAdmin.ts'
import { createInviteLink } from '../data/siteInvites.ts'
import { listSubscriptions } from '../data/subscriptions.ts'
import { missingPlan, nowRun, planNote, runNames } from '../lib/managers.ts'
import type { Plan } from '../lib/plans.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { Switch } from '../ui/Switch.tsx'
import { toast } from '../ui/toast.ts'
import { ManagersSheet, personOf } from './ManagersSheet.tsx'

type Data = { admins: { id: string; since: string }[]; members: Member[]; plans: Map<string, Plan[]> }

/** Quién lleva un rocódromo: sumar, quitar, pasárselo a otra persona o invitar a quien no tiene cuenta. Solo para el administrador principal. */
export function SiteAdmins({ site, askedBy }: { site: { id: string; name: string }; askedBy?: string }) {
  const me = useAuth().profile!.id
  const [data, setData] = useState<Data | null>(null)
  const [open, setOpen] = useState<'lista' | 'invitar' | null>(null)
  const [withPlan, setWithPlan] = useState(true)
  const [link, setLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const load = useCallback((): Promise<Data> => Promise.all([listAdminsOf(site.id), listMembers(), listSubscriptions()])
    .then(([admins, members, plans]) => ({ admins, members, plans })), [site.id])
  useEffect(() => { load().then(setData, (e: Error) => setError(e.message)) }, [load])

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

  if (!data) return error && <p role="alert" className="error">{error}</p>
  // Sin nadie apuntado, lo gestiona quien mira
  const idsOf = ({ admins }: Data) => (admins.length ? admins.map((a) => a.id) : [me])
  const peopleOf = (d: Data) => idsOf(d).flatMap((id) => d.members.filter((m) => m.id === id)).map((m) => personOf(m, d.plans))
  const people = peopleOf(data)
  const missing = missingPlan(people)

  const save = ({ ids, withPlan: activate }: { ids: string[]; withPlan: string[] }) => run(async () => {
    const before = data.admins.map((a) => a.id)
    await changeSiteAdmins(site.id, { added: ids.filter((id) => !before.includes(id)), removed: before.filter((id) => !ids.includes(id)), withPlan: activate })
    const fresh = await load()
    setData(fresh)
    show(null)
    toast(nowRun(peopleOf(fresh), { me }))
  })

  return (
    <>
      <ul className="grupo">
        <li>
          <button type="button" className="rowlink" onClick={() => show('lista')}>
            <span className="txt">Quién lo lleva<small>{runNames(people, { me })}</small></span>
          </button>
        </li>
      </ul>
      {missing.length > 0 && <p className="error">{planNote(missing)}</p>}
      {open === 'lista' && (
        <ManagersSheet title="Quién lo lleva" members={data.members} plans={data.plans} me={me} current={idsOf(data)} activate={missing.length === 0} moving
          since={new Map(data.admins.map((a) => [a.id, a.since]))} asked={askedBy ? { id: askedBy, text: 'Lo pidió' } : undefined}
          busy={busy} error={error} onClose={() => show(null)} onSave={save} onInvite={() => show('invitar')} />
      )}
      {open === 'invitar' && (
        <Sheet title="Invitar a alguien sin cuenta" onClose={() => { if (!busy) show(null) }}>
          <p className="sub">Mándale este enlace. Cuando lo abra y cree su cuenta, llevará también {site.name}. Quien ya lo lleva sigue igual.</p>
          <ul className="grupo"><Switch label="Activar su suscripción" hint="Administrador de sitio" name="Activar su suscripción" on={withPlan} disabled={busy || link !== null} onClick={() => setWithPlan(!withPlan)} /></ul>
          <p className="muted">Si lo dejas apagado, se la activas tú cuando toque. El enlace vale para una sola persona y caduca en 7 días.</p>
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
