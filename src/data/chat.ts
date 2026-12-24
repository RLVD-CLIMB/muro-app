// Los mensajes entre entrenador y cliente: leerlos, enviarlos, cambiarlos y verlos llegar en vivo.
import { plain, type Attachment, type Message } from '../lib/chat.ts'
import { unreadMessages, type Read } from '../lib/training.ts'
import { reduceVideos, removeChatMedia, uploadChatFiles } from './chatMedia.ts'
import { cached, isNetworkFailure } from './offlineCache.ts'
import { createOutbox, deviceStore, keepSending, OtherAccount, type Note, type Outbox, type Outgoing } from './outbox.ts'
import { supabase } from './supabase.ts'

/** Cuántos se piden de una vez */
export const PAGE = 50
const COLS = 'id,coach_id,client_id,sender_id,session_log_id,body,attachments,created_at,reply_to,at_second,edited_at,deleted_at,coach_reaction,client_reaction'
const fail = (text: string, cause: unknown) => new Error(text, { cause })

/** Los últimos de la conversación, del más viejo al más nuevo; con `before`, los anteriores a ese momento. */
export async function listMessages(coach: string, client: string, before?: string): Promise<Message[]> {
  const load = async () => {
    let q = supabase.from('messages').select(COLS).eq('coach_id', coach).eq('client_id', client)
    if (before) q = q.lt('created_at', before)
    const { data, error } = await q.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE)
    if (error) throw error
    return (data as Message[]).reverse()
  }
  return before ? load() : cached(`chat:${coach}:${client}`, load)
}
/** Los citados que no están en lo que ya se ha cargado. */
export async function getMessages(ids: string[]): Promise<Message[]> {
  const { data, error } = await supabase.from('messages').select(COLS).in('id', ids)
  if (error) throw error
  return data as Message[]
}
/** Lo último de cada una de mis conversaciones, lo más nuevo primero. */
// shortcut: se mira en los últimos 500 mensajes; quien no haya escrito desde entonces sale sin su última frase. Con más volumen, una función en la base
export const listLastMessages = () => cached('chats', async (): Promise<Message[]> => {
  const { data, error } = await supabase.from('messages').select(COLS).order('created_at', { ascending: false }).limit(500)
  if (error) throw error
  const seen = new Set<string>()
  return (data as Message[]).filter((m) => { const k = `${m.coach_id} ${m.client_id}`; return !seen.has(k) && seen.add(k) })
})
/** Hasta dónde ha leído cada uno en mis conversaciones. */
export async function listAllReads(): Promise<(Read & { user_id: string })[]> {
  const { data, error } = await supabase.from('message_reads').select('user_id,coach_id,client_id,read_at')
  if (error) throw error
  return data as (Read & { user_id: string })[]
}
/** Avisa cuando cambia algo en cualquiera de mis conversaciones, o al volver a la app. */
export function watchInbox(cb: () => void): () => void {
  // Las reglas de lectura deciden qué llega. El nombre es único: dos pantallas pueden escuchar a la vez
  const live = supabase.channel(`buzon:${crypto.randomUUID()}`).on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, cb).subscribe()
  const wake = () => { if (document.visibilityState === 'visible') cb() }
  document.addEventListener('visibilitychange', wake)
  return () => { document.removeEventListener('visibilitychange', wake); void supabase.removeChannel(live) }
}
/** Los mensajes que me han escrito y aún no he leído, del más nuevo al más viejo. */
export async function listUnread(): Promise<Message[]> {
  const me = (await supabase.auth.getSession()).data.session?.user.id
  if (!me) return []
  const [messages, reads, links] = await Promise.all([
    supabase.from('messages').select(COLS).neq('sender_id', me).order('created_at', { ascending: false }).limit(100),
    supabase.from('message_reads').select('coach_id,client_id,read_at').eq('user_id', me),
    supabase.from('coach_clients').select('coach_id,client_id').eq('status', 'activo'),
  ])
  if (messages.error || reads.error || links.error) return []
  return unreadMessages(messages.data as Message[], reads.data as Read[], links.data as { coach_id: string; client_id: string }[])
}

/** Hasta dónde ha leído cada uno de los dos. */
export async function listReads(coach: string, client: string): Promise<{ user_id: string; read_at: string }[]> {
  const { data, error } = await supabase.from('message_reads').select('user_id,read_at').eq('coach_id', coach).eq('client_id', client)
  if (error) throw error
  return data as { user_id: string; read_at: string }[]
}
export async function markRead(coach: string, client: string, upTo: string): Promise<void> {
  const { error } = await supabase.from('message_reads').upsert({ coach_id: coach, client_id: client, read_at: upTo }, { onConflict: 'user_id,coach_id,client_id' })
  if (error) throw fail('No se pudo marcar como leído', error)
}

/** Un texto suelto, sin pasar por la cola: escribir a varios desde Clientes y Grupos. */
export async function sendMessage(coach: string, client: string, body: string): Promise<void> {
  const { error } = await supabase.from('messages').insert({ coach_id: coach, client_id: client, body: plain(body) })
  if (error) throw fail('No se pudo enviar el mensaje', error)
}
/** La base firma cada mensaje con la sesión abierta: con otra cuenta en el mismo móvil saldría a nombre de otro. */
async function sameAccount(o: Outgoing) {
  if ((await supabase.auth.getSession()).data.session?.user.id !== o.sender_id) throw new OtherAccount()
}
/** Sube sus archivos y lo guarda. Repetirlo no lo duplica. `wanted`: si no se ha cancelado mientras subía. */
export async function deliver(o: Outgoing, wanted = () => true, note: Note = () => {}): Promise<Message> {
  const sent = async () => {
    const { data, error } = await supabase.from('messages').select(COLS).eq('id', o.id).single()
    if (error) throw error
    return data as Message
  }
  await sameAccount(o)
  let attachments: Attachment[] = []
  if (o.files.length) {
    // Con un vídeo, la mitad de la espera es reducirlo
    const half = o.files.some((f) => f.cut) ? 0.5 : 0
    const files = await reduceVideos(o.files, wanted, (p) => note({ progress: p * half }))
    if (half) note({ files })
    await sameAccount(o)
    try { attachments = await uploadChatFiles(o, files, wanted, (p) => note({ progress: half + p * (1 - half) })) } catch (e) {
      if ((e as { code?: string }).code === '23505') return sent()
      throw e
    }
    if (!wanted()) throw new Error('Cancelado') // lo subido se limpia solo a partir del día siguiente
    await sameAccount(o)
  }
  const { id, coach_id, client_id, session_log_id, body, reply_to, at_second } = o
  const { data, error } = await supabase.from('messages')
    .insert({ id, coach_id, client_id, session_log_id, body, reply_to, at_second, attachments }).select(COLS).single()
  if (!error) return data as Message
  if (error.code !== '23505') throw error
  return sent()
}

async function change(call: PromiseLike<{ error: { message: string } | null }>, text: string) {
  const { error } = await call
  if (error) throw fail(isNetworkFailure(error) ? 'Sin conexión: el cambio no se ha guardado' : text, error)
}
export const editMessage = (id: string, body: string) => change(supabase.rpc('edit_message', { m: id, new_body: body }), 'Ese mensaje ya no se puede cambiar')
export const reactMessage = (id: string, emoji: string | null) => change(supabase.rpc('react_message', { m: id, emoji: emoji as string /* null la quita: los tipos no lo saben */ }), 'No se pudo reaccionar')
export async function deleteMessage(m: Message): Promise<void> {
  await change(supabase.rpc('delete_message', { m: m.id }), 'No se pudo eliminar')
  await removeChatMedia(m.attachments.map((a) => a.path))
}

export type Doing = 'escribiendo' | 'grabando' | null
const TYPING_EVERY_MS = 2_000
const TYPING_OFF_MS = 4_000
/** La conversación en vivo, con las mismas reglas de lectura. `back`: puede haberse perdido algo, hay que volver a pedirlo. */
export function watchChat(coach: string, client: string, on: { message(m: Message): void; read(user: string, at: string): void; typing(what: Doing): void; back(): void }) {
  const table = (name: string) => ({ event: '*' as const, schema: 'public', table: name, filter: `client_id=eq.${client}` })
  type Change = { new: Partial<Message> & { user_id?: string; read_at?: string } }
  const live = supabase.channel(`chat:${coach}:${client}`)
    // Al cambiar un mensaje largo la base puede callar lo que no ha cambiado: quien lo recibe lo junta con lo que tenía
    .on('postgres_changes', table('messages'), (p: Change) => { if (p.new.coach_id === coach) on.message(p.new as Message) })
    .on('postgres_changes', table('message_reads'), (p: Change) => { if (p.new.coach_id === coach) on.read(p.new.user_id!, p.new.read_at!) })
    .subscribe((status: string) => {
      if (status === 'SUBSCRIBED') on.back()
    })

  let off = 0, last: Doing = null, at = 0
  const typing = supabase.channel(`escribiendo:${coach}:${client}`, { config: { private: true } })
    .on('broadcast', { event: 'escribe' }, ({ payload }: { payload: { what: Doing } }) => {
      clearTimeout(off)
      on.typing(payload.what)
      if (payload.what) off = window.setTimeout(() => on.typing(null), TYPING_OFF_MS)
    })
  // Un canal privado comprueba quién eres al entrar: antes hay que darle la sesión
  void supabase.realtime.setAuth().then(() => typing.subscribe()).catch(() => { /* sin «escribiendo…», el chat funciona igual */ })

  // El iPhone duerme la app en segundo plano y la conexión se corta sin avisar
  const wake = () => { if (document.visibilityState === 'visible') on.back() }
  document.addEventListener('visibilitychange', wake)
  return {
    typing(what: Doing) {
      if (what === last && (!what || Date.now() - at < TYPING_EVERY_MS)) return
      last = what
      at = Date.now()
      void typing.send({ type: 'broadcast', event: 'escribe', payload: { what } })
    },
    stop() {
      clearTimeout(off)
      document.removeEventListener('visibilitychange', wake)
      void supabase.removeChannel(live)
      void supabase.removeChannel(typing)
    },
  }
}

let box: Outbox | undefined
/** La cola de esta cuenta. La primera vez que se pide empieza a enviar lo que quedara. */
export async function outbox(me: string): Promise<Outbox> {
  const first = !box
  box ??= createOutbox(deviceStore(), deliver)
  await box.open(me)
  if (first) keepSending(box)
  return box
}
