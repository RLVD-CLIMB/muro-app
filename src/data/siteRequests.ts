import { watchTable } from './live.ts'
import { supabase } from './supabase.ts'
import type { SiteKind } from './sites.ts'

const BUCKET = 'site-requests'
export const MAX_REQUEST_PHOTOS = 6

export type RequestState = 'pendiente' | 'cambios' | 'aprobado' | 'rechazado'
export type RequestPhoto = { path: string; position: number; issue: string | null; url?: string }
export type SiteRequest = {
  id: string
  siteId: string | null
  userId: string
  name: string
  kind: SiteKind
  state: RequestState
  note: string | null
  createdAt: string
  decidedAt: string | null
  /** Quien lo pide dice que lo lleva. Solo cuenta con la pregunta encendida (`asksManager`) */
  runsIt: boolean
  photos: RequestPhoto[]
}
/** Una fila de «Rocódromos pedidos» */
export type MyRequest = Pick<SiteRequest, 'id' | 'siteId' | 'name' | 'state' | 'note' | 'createdAt'> & {
  thumb: string | null
  /** Las fotos que hay que cambiar, por su número */
  bad: number[]
  /** Aprobado y con alguna pared publicada */
  inApp: boolean
}
export type RequestDraft = { id: string; userId: string; name: string; kind: SiteKind; lat: number; lng: number; runsIt: boolean; thumb: string | null; photos: { id: string; blob: Blob }[] }

const files = () => supabase.storage.from(BUCKET)
/** Los avisos escritos en la base se enseñan tal cual; un error técnico, con palabras de aquí */
const fail = (error: { code?: string; message: string } | null, message: string) => {
  if (error) throw new Error(error.code === 'P0001' ? error.message : message)
}

/** Quita del almacén las fotos que subió esa persona, salvo las de las solicitudes `keep`. Dice si se han ido todas. */
export async function clearRequestPhotos(userId: string, keep: readonly string[] = []): Promise<boolean> {
  // shortcut: mil solicitudes por persona; si alguien llega, leer la lista por páginas
  const { data, error } = await files().list(userId, { limit: 1000 })
  let done = !error
  for (const folder of (data ?? []).filter((f) => !keep.includes(f.name))) {
    const { data: old } = await files().list(`${userId}/${folder.name}`)
    if (old?.length && (await files().remove(old.map((f) => `${userId}/${folder.name}/${f.name}`))).error) done = false
  }
  return done
}

async function upload(path: string, blob: Blob, message: string) {
  const { error } = await files().upload(path, blob, { contentType: 'image/jpeg' })
  // Ya estaba subida de un intento anterior
  if (error && (error as { statusCode?: string }).statusCode !== '409') throw new Error(message)
}

/** Sube las fotos y luego crea la solicitud de una vez. Repetirlo tras un corte no duplica nada. */
export async function sendSiteRequest(d: RequestDraft): Promise<void> {
  // Las de envíos que no llegaron a salir ocupan sitio; las de las demás solicitudes no se tocan
  const { data: sent } = await supabase.from('site_requests').select('id').eq('user_id', d.userId)
  if (sent) await clearRequestPhotos(d.userId, [d.id, ...sent.map((r) => r.id)])
  const paths = d.photos.map((p) => `${d.userId}/${d.id}/${p.id}.jpg`)
  for (const [i, p] of d.photos.entries()) await upload(paths[i]!, p.blob, `No se pudo subir la foto ${i + 1}. Vuelve a intentarlo`)
  const { error } = await supabase.rpc('request_site', { id: d.id, name: d.name.trim(), kind: d.kind, lat: d.lat, lng: d.lng, photos: paths, runs_it: d.runsIt, ...(d.thumb && { thumb: d.thumb }) })
  fail(error, 'No se pudo enviar. Vuelve a intentarlo')
}

type Row = { id: string; site_id: string | null; user_id: string; name: string; kind: string; state: string; note: string | null; created_at: string; decided_at: string | null; runs_it?: boolean }

/** Las solicitudes con sus fotos; `signed` pide además las direcciones temporales (una hora) para verlas */
async function withPhotos(rows: Row[], signed: boolean): Promise<SiteRequest[]> {
  if (rows.length === 0) return []
  const { data, error } = await supabase.from('site_request_photos').select('path, position, issue, request_id').in('request_id', rows.map((r) => r.id)).order('position')
  if (error) throw new Error('No se pudieron cargar las fotos')
  const urls = new Map<string, string>()
  if (signed && data.length) {
    const { data: links } = await files().createSignedUrls(data.map((p) => p.path), 3600)
    links?.forEach((l) => { if (l.path && l.signedUrl) urls.set(l.path, l.signedUrl) })
  }
  return rows.map((r) => ({
    id: r.id, siteId: r.site_id, userId: r.user_id, name: r.name, kind: r.kind as SiteKind, state: r.state as RequestState,
    note: r.note, createdAt: r.created_at, decidedAt: r.decided_at, runsIt: r.runs_it ?? false,
    photos: data.filter((p) => p.request_id === r.id).map(({ path, position, issue }) => ({ path, position, issue, url: urls.get(path) })),
  }))
}

/** Los rocódromos aprobados que ve esta persona: los que ya tienen pared y los que lleva ella */
export async function sitesInApp(): Promise<Set<string>> {
  const { data, error } = await supabase.from('sites').select('id').eq('status', 'aprobado')
  if (error) throw new Error('No se pudieron cargar los rocódromos')
  return new Set(data.map((s) => s.id))
}

/** Solo cómo va cada una, para la fila del Perfil: la lista entera trae también las miniaturas */
export async function requestStates(userId: string): Promise<{ id: string; siteId: string | null; state: RequestState }[]> {
  const { data, error } = await supabase.from('site_requests').select('id, site_id, state').eq('user_id', userId)
  if (error) throw new Error('No se pudieron cargar tus solicitudes')
  return data.map((r) => ({ id: r.id, siteId: r.site_id, state: r.state as RequestState }))
}

/** Todo lo que ha pedido esta persona, de lo más nuevo a lo más antiguo */
export async function listMyRequests(userId: string): Promise<MyRequest[]> {
  const { data, error } = await supabase.from('site_requests').select('*').eq('user_id', userId).order('created_at', { ascending: false })
  if (error) throw new Error('No se pudieron cargar tus solicitudes')
  const waiting = data.filter((r) => r.state === 'cambios').map((r) => r.id)
  const approved = data.some((r) => r.state === 'aprobado')
  const [photos, visible] = await Promise.all([
    waiting.length ? supabase.from('site_request_photos').select('request_id, position').in('request_id', waiting).not('issue', 'is', null).order('position') : null,
    approved ? sitesInApp() : new Set<string>(),
  ])
  if (photos?.error) throw new Error('No se pudieron cargar tus solicitudes')
  return data.map((r) => ({
    id: r.id, siteId: r.site_id, name: r.name, state: r.state as RequestState, note: r.note, createdAt: r.created_at, thumb: r.thumb,
    bad: (photos?.data ?? []).filter((p) => p.request_id === r.id).map((p) => p.position),
    inApp: r.state === 'aprobado' && r.site_id !== null && visible.has(r.site_id),
  }))
}

/** Si al pedir un rocódromo se pregunta «¿Lo llevas tú?» */
export async function asksManager(): Promise<boolean> {
  const { data, error } = await supabase.rpc('ask_site_manager')
  if (error) throw new Error('No se pudo comprobar')
  return data
}

/** Solo el administrador principal */
export async function setAsksManager(value: boolean): Promise<void> {
  if ((await supabase.rpc('set_ask_site_manager', { value })).error) throw new Error('No se pudo guardar')
}

export async function replacePhoto(request: SiteRequest, old: string, blob: Blob): Promise<void> {
  const path = `${request.userId}/${request.id}/${crypto.randomUUID()}.jpg`
  await upload(path, blob, 'No se pudo subir la foto. Vuelve a intentarlo')
  const { error } = await supabase.rpc('replace_request_photo', { r: request.id, old, new: path })
  if (error) {
    await files().remove([path])
    fail(error, 'No se pudo cambiar la foto. Vuelve a intentarlo')
  }
  await files().remove([old])
}

export async function withdrawRequest(id: string): Promise<void> {
  const { data, error } = await supabase.rpc('withdraw_site_request', { r: id })
  fail(error, 'No se pudo retirar. Vuelve a intentarlo')
  if (data?.length) await files().remove(data)
}

// ── Lo que hace el administrador principal ──

/** Cuántas esperan que las mire: las que están pendientes de otras fotos esperan a quien las pidió */
export async function countPendingRequests(): Promise<number> {
  const { count, error } = await supabase.from('site_requests').select('id', { count: 'exact', head: true }).eq('state', 'pendiente')
  if (error) throw new Error('No se pudieron contar las solicitudes')
  return count ?? 0
}
export const watchRequests = (cb: () => void) => watchTable('site_requests', cb)

/** Las que esperan algo, de la más antigua a la más nueva */
export async function listOpenRequests(): Promise<SiteRequest[]> {
  const { data, error } = await supabase.from('site_requests').select('*').in('state', ['pendiente', 'cambios']).order('created_at')
  if (error) throw new Error('No se pudieron cargar las solicitudes')
  return withPhotos(data, false)
}

export async function getRequest(id: string): Promise<SiteRequest | null> {
  const { data, error } = await supabase.from('site_requests').select('*').eq('id', id)
  if (error) throw new Error('No se pudo cargar la solicitud')
  return (await withPhotos(data, true))[0] ?? null
}

/** La solicitud de la que salió un sitio, si alguien lo pidió. Solo la lee el administrador principal. */
export async function requestOfSite(siteId: string): Promise<{ id: string; userId: string; state: RequestState } | null> {
  const { data, error } = await supabase.from('site_requests').select('id, user_id, state').eq('site_id', siteId)
  if (error) throw new Error('No se pudo comprobar la solicitud')
  return data[0] ? { id: data[0].id, userId: data[0].user_id, state: data[0].state as RequestState } : null
}

/** `chosen`: quién lo llevará y a quién se le activa la suscripción. Sin decirlo, lo decide la base: el principal, o quien lo pide si ya es administrador */
export async function approveRequest(id: string, chosen?: { managers: string[]; withPlan: string[] }): Promise<void> {
  const { error } = await supabase.rpc('approve_site_request', { r: id, ...(chosen && { managers: chosen.managers, with_plan: chosen.withPlan }) })
  fail(error, 'No se pudo aprobar. Vuelve a intentarlo')
}

/** `issues`: qué falla en cada foto, por su ruta */
export async function askPhotos(id: string, issues: Record<string, string>, note: string): Promise<void> {
  const { error } = await supabase.rpc('ask_request_photos', { r: id, issues, note })
  fail(error, 'No se pudo pedir. Vuelve a intentarlo')
}

export async function rejectRequest(id: string, note: string): Promise<void> {
  const { data, error } = await supabase.rpc('reject_site_request', { r: id, note })
  fail(error, 'No se pudo rechazar. Vuelve a intentarlo')
  if (data?.length) await files().remove(data)
}

/** Las fotos como archivos, para montar la pared con ellas en el asistente */
export async function requestFiles(paths: string[]): Promise<File[]> {
  return Promise.all(paths.map(async (path, i) => {
    const { data, error } = await files().download(path)
    if (error || !data) throw new Error('No se pudieron descargar las fotos. Vuelve a intentarlo')
    return new File([data], `foto-${i + 1}.jpg`, { type: 'image/jpeg' })
  }))
}
