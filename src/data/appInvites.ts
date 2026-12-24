import { supabase } from './supabase.ts'

export const APP_INVITE_PATH = '/invitacion'
const KEY = 'invitacion-app'

/** Como el de llevar un rocódromo: se guarda en el móvil mientras se crea la cuenta */
export const keptAppInvite = () => localStorage.getItem(KEY)
export const keepAppInvite = (token: string) => localStorage.setItem(KEY, token)
export const dropAppInvite = () => localStorage.removeItem(KEY)

/** Para una persona, 7 días. Va detrás de «#» para que no quede en registros de servidores. */
export async function createAppInviteLink(): Promise<string> {
  const { data, error } = await supabase.rpc('create_app_invite')
  if (error || !data) throw new Error(error?.code === 'P0001' ? error.message : 'No se pudo crear el enlace. Vuelve a intentarlo')
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${APP_INVITE_PATH}#${data}`
}

export const DEAD_INVITE = 'Este enlace ya no vale. Pide otro a quien te lo mandó'

/** Quién invita; `null` si el enlace no vale */
export async function appInviteFrom(token: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('app_invite_from', { token })
  if (error) throw new Error('No se pudo comprobar el enlace. Revisa la conexión')
  return data
}

/** Lo que ya no se arregla reintentando */
export class AppInviteError extends Error {}

export async function acceptAppInvite(token: string, name: string): Promise<void> {
  const { error } = await supabase.rpc('accept_app_invite', { token, name })
  if (error?.code === 'P0001') throw new AppInviteError(error.message)
  if (error) throw new Error('No se pudo crear la cuenta. Vuelve a intentarlo')
}
