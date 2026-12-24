import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { usePaidOn } from '../auth/usePaid.ts'
import { listManageRequests, managedSiteIds, type ManageRequest } from '../data/manageRequests.ts'
import { ManageSheet } from './ManageSheet.tsx'

/** En la carpeta de un rocódromo: quien pide llevarlo también */
export function ManageCards({ siteId }: { siteId: string }) {
  const me = useAuth().profile?.id
  const paid = usePaidOn()
  const [data, setData] = useState<{ list: ManageRequest[]; orphan: boolean } | null>(null)
  const [open, setOpen] = useState<ManageRequest | null>(null)
  useEffect(() => {
    if (paid) Promise.all([listManageRequests(), managedSiteIds()]).then(([all, taken]) =>
      setData({ list: all.filter((r) => r.siteId === siteId && r.state === 'pendiente' && r.userId !== me), orphan: !taken.has(siteId) }), () => {})
  }, [paid, siteId, me])
  return (
    <>
      {data?.list.map((r) => (
        <div key={r.id} className="pend">
          <span><strong>{r.person}</strong><small>{data.orphan ? `Quiere llevar ${r.site}` : 'Quiere llevarlo contigo'}</small></span>
          <button type="button" className="button" onClick={() => setOpen(r)}>Responder</button>
        </div>
      ))}
      {open && (
        <ManageSheet request={open} orphan={data!.orphan} onClose={() => setOpen(null)}
          onDone={() => { setData((d) => d && { ...d, list: d.list.filter((r) => r.id !== open.id) }); setOpen(null) }} />
      )}
    </>
  )
}
