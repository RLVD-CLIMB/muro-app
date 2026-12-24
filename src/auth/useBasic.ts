import { useEffect, useState } from 'react'
import { getPlans } from '../data/subscriptions.ts'
import { useAuth } from './AuthProvider.tsx'

/** Si puede crear y sale en Comunidad. Ante la duda, sí: quien decide de verdad es la base. */
export function useBasic(): boolean {
  const { profile } = useAuth()
  const id = profile && !profile.is_admin ? profile.id : null
  const [none, setNone] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    getPlans(id).then((plans) => { if (alive) setNone(plans.length ? null : id) }, () => {})
    return () => { alive = false }
  }, [id])
  return !id || none !== id
}
