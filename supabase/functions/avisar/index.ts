// Envía el aviso al móvil cuando llega un mensaje de entreno o una invitación.
// La llama un «Database Webhook» de Supabase (INSERT en `messages`, INSERT y UPDATE en `coach_clients`).
// Secretos (solo en Supabase, nunca en el repositorio): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, AVISOS_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const env = (k: string) => Deno.env.get(k)!

Deno.serve(async (req) => {
  // Sin la contraseña compartida cualquiera podría mandar avisos
  if (!env('AVISOS_SECRET') || req.headers.get('x-avisos-secret') !== env('AVISOS_SECRET')) return new Response('no', { status: 401 })
  const { type, table, record, old_record } = await req.json()
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))

  let to: string, from: string, body: string
  if (table === 'messages' && type === 'INSERT') {
    from = record.sender_id
    to = record.sender_id === record.coach_id ? record.client_id : record.coach_id
    body = 'te ha escrito' // el texto no va en el aviso: se vería en la pantalla bloqueada
  } else if (table === 'coach_clients' && record.status === 'invitado' && old_record?.status !== 'invitado') {
    from = record.coach_id
    to = record.client_id
    body = 'quiere entrenarte'
  } else return new Response('nada que avisar')

  const [{ data: who }, { data: devices }] = await Promise.all([
    db.from('profiles').select('display_name').eq('id', from).maybeSingle(),
    db.from('push_subscriptions').select('endpoint,p256dh,auth').eq('user_id', to),
  ])
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
  const payload = JSON.stringify({ title: 'Spraywall', body: `${who?.display_name ?? 'Alguien'} ${body}`, tag: `${table}:${from}` })
  await Promise.all((devices ?? []).map((d) =>
    webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload)
      // Un aparato que ya no existe se olvida
      .catch(async (e) => { if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', d.endpoint) })))
  return new Response('ok')
})
