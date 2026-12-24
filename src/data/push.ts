import { supabase } from './supabase.ts'
// shortcut: estas tablas aún no están en los tipos generados; quitar `as any` tras `npm run db:types`.
const db = () => supabase as any // eslint-disable-line @typescript-eslint/no-explicit-any

/** La clave pública de envío. Sin ella los avisos no están configurados y no se ofrecen. */
const PUBLIC_KEY: string | undefined = import.meta.env.VITE_VAPID_PUBLIC_KEY

export type PushState = 'sin-configurar' | 'no-disponible' | 'bloqueados' | 'apagados' | 'encendidos'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const current = async () => (await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL))?.pushManager.getSubscription()

export async function pushState(): Promise<PushState> {
  if (!PUBLIC_KEY) return 'sin-configurar'
  if (!supported()) return 'no-disponible'
  if (Notification.permission === 'denied') return 'bloqueados'
  return (await current()) ? 'encendidos' : 'apagados'
}

const keyBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export async function enablePush(): Promise<PushState> {
  if (await Notification.requestPermission() !== 'granted') return 'bloqueados'
  await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
  const registration = await navigator.serviceWorker.ready
  const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY!) })
  const { endpoint, keys } = sub.toJSON()
  const { error } = await db().rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: keys!.p256dh, p_auth: keys!.auth })
  if (error) {
    await sub.unsubscribe()
    throw new Error('No se pudieron activar los avisos')
  }
  return 'encendidos'
}

export async function disablePush(): Promise<PushState> {
  const sub = supported() ? await current() : null
  if (sub) {
    // A la vez: sin red, lo del servidor puede no contestar nunca y este móvil tiene que callarse igual
    await Promise.all([sub.unsubscribe(), db().from('push_subscriptions').delete().eq('endpoint', sub.endpoint)])
  }
  return 'apagados'
}
