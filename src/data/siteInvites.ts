import { BLOCKED_MESSAGE } from '../auth/tries.ts'
import { INVALID_CODE_MESSAGE, JoinError } from './profiles.ts'
import { wrongCode } from './sites.ts'
import { supabase } from './supabase.ts'

export const INVITE_PATH = '/llevar-rocodromo'
const KEY = 'invitacion-rocodromo'

/** El enlace se guarda en el móvil mientras se crea la cuenta y se confirma el correo */
export const keptInvite = () => localStorage.getItem(KEY)
export const keepInvite = (token: string) => localStorage.setItem(KEY, token)
export const dropInvite = () => localStorage.removeItem(KEY)

/** Un enlace para una persona, válido 7 días. Va detrás de «#» para que no quede en registros de servidores. */
export async function createInviteLink(siteId: string, withPlan: boolean): Promise<string> {
  const { data, error } = await supabase.rpc('create_site_invite', { s: siteId, with_plan: withPlan })
  if (error || !data) throw new Error(error?.code === 'P0001' ? error.message : 'No se pudo crear el enlace. Vuelve a intentarlo')
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${INVITE_PATH}#${data}`
}

/** Lo que ya no se arregla reintentando */
export class InviteError extends Error {}

export async function acceptInvite(token: string, name?: string, code = ''): Promise<{ site: string; active: boolean }> {
  const { data, error } = await supabase.rpc('accept_site_invite', { token, name, ...(code && { code }) })
  if (error?.message.includes('Demasiados intentos')) throw new JoinError(BLOCKED_MESSAGE)
  if (error?.code === 'P0001') throw new InviteError(error.message)
  if (error) throw new Error('No se pudo aceptar. Vuelve a intentarlo')
  // Con un código erróneo la base no devuelve nada (así cuenta el intento fallido)
  if (!data) throw new JoinError(await wrongCode(INVALID_CODE_MESSAGE))
  return data as { site: string; active: boolean }
}
