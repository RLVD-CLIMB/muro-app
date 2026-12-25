import { BLOCKED_MESSAGE } from '../auth/tries.ts'
import { setCurrentSite } from './currentSite.ts'
import { INVALID_CODE_MESSAGE, JoinError } from './profiles.ts'
import { wrongCode } from './sites.ts'
import { supabase } from './supabase.ts'

export const APP_INVITE_PATH = '/invitacion'
const KEY = 'invitacion-app'

/** Como el de llevar un rocódromo: se guarda en el móvil mientras se crea la cuenta */
export const keptAppInvite = () => localStorage.getItem(KEY)
export const keepAppInvite = (token: string) => localStorage.setItem(KEY, token)
export const dropAppInvite = () => localStorage.removeItem(KEY)

export type InviteSite = { id: string; name: string }

/** Los rocódromos a los que puede invitar: los que lleva, o todos si es el principal */
export async function inviteSites(): Promise<InviteSite[]> {
  const { data, error } = await supabase.rpc('invite_sites')
  if (error) throw new Error('No se pudo preparar la invitación. Vuelve a intentarlo')
  return data
}

/** Para una persona, 7 días; a la app o, con `site`, a un rocódromo. Va detrás de «#» para que no quede en registros de servidores. */
export async function createAppInviteLink(site?: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_app_invite', site ? { site } : {})
  if (error || !data) throw new Error(error?.code === 'P0001' ? error.message : 'No se pudo crear el enlace. Vuelve a intentarlo')
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${APP_INVITE_PATH}#${data}`
}

export const DEAD_INVITE = 'Este enlace ya no vale. Pide otro a quien te lo mandó'

export type AppInvite = { from: string; site_id: string | null; site: string | null }

/** Quién invita y a dónde (`site` nulo: a la app); `null` si el enlace no vale */
export async function appInviteInfo(token: string): Promise<AppInvite | null> {
  const { data, error } = await supabase.rpc('app_invite_info', { token })
  if (error) throw new Error('No se pudo comprobar el enlace. Revisa la conexión')
  return data as AppInvite | null
}

/** Lo que ya no se arregla reintentando */
export class AppInviteError extends Error {}

/** Crea la cuenta o, si ya la tiene, abre las paredes del rocódromo; después se mira ese rocódromo */
export async function acceptAppInvite(token: string, name: string, code = ''): Promise<void> {
  const invite = await appInviteInfo(token)
  const { data, error } = await supabase.rpc('accept_app_invite', { token, name, ...(code && { code }) })
  if (error?.message.includes('Demasiados intentos')) throw new JoinError(BLOCKED_MESSAGE)
  if (error?.code === 'P0001') throw new AppInviteError(error.message)
  if (error) throw new Error('No se pudo aceptar la invitación. Vuelve a intentarlo')
  // Con un código erróneo la base devuelve una fila vacía (así cuenta el intento fallido)
  if (!(data as { id?: string } | null)?.id) throw new JoinError(await wrongCode(INVALID_CODE_MESSAGE))
  if (invite?.site_id) setCurrentSite(invite.site_id)
}
