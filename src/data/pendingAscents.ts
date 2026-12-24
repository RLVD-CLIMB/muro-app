// «¡Hecho!» sin cobertura
import { pendingQueue } from './pendingQueue.ts'
import { supabase } from './supabase.ts'

export type PendingAscent = {
  /** Lo pone el móvil: si la primera vez llegó pero se perdió la respuesta, reenviarla no la duplica */
  id: string
  problem_id: string
  stars: number
  grade: number
  attempts: number
  climbed_on: string
  note: string
  /** El del bloque, para decir cuál no se pudo apuntar; la base no lo recibe */
  name?: string
}

const queue = pendingQueue<PendingAscent>('spraywall-pendientes', (r) => r.id, async ({ name: _, ...row }) => {
  const { error } = await supabase.from('ascents').insert(row)
  if (error && error.code !== '23505') throw error
})
export const pendingAscents = queue.list
export const sendAscent = queue.send
export const sendPending = queue.flush
export const refusedAscents = queue.refused
export const forgetRefused = queue.forget
