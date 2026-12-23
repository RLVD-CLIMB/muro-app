import { useCallback, useEffect, useState } from 'react'
import { listMySites, type MySite } from '../data/siteAdmin.ts'
import { useAuth } from './AuthProvider.tsx'

/** Los rocódromos que lleva quien ha entrado. `null` mientras se mira; con `skip` no se pregunta. */
export function useMySites(skip = false) {
  const id = useAuth().profile?.id
  const [sites, setSites] = useState<MySite[] | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    if (!id || skip) return
    listMySites(id).then((s) => { setSites(s); setFailed(false) }, () => setFailed(true))
  }, [id, skip])
  useEffect(load, [load])
  return { sites, failed, retry: load }
}
