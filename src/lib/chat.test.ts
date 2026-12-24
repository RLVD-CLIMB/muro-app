import { actionsFor, commentsOf, dayLabel, expired, rows, summary, type Attachment, type Message } from './chat.ts'

const NOW = new Date('2027-01-20T18:00:00').getTime()
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString()
let n = 0
const msg = (sender_id: string, min: number, x: Partial<Message> = {}): Message => ({
  id: `m${++n}`, coach_id: 'k', client_id: 'c', sender_id, session_log_id: null, body: 'Hola', attachments: [], created_at: ago(min),
  reply_to: null, at_second: null, edited_at: null, deleted_at: null, coach_reaction: null, client_reaction: null, ...x,
})
const video: Attachment = { path: 'v60/k/c/m/0.mp4', kind: 'video', until: new Date(NOW + 86_400_000).toISOString() }
const kinds = (list: Message[], readAt: string | null) => rows(list, 'k', readAt).map((r) => (r.t === 'msg' ? `${r.m.id}${r.first ? '<' : ''}${r.last ? '>' : ''}` : r.t === 'unread' ? `sin leer ${r.n}` : 'día'))

test('un separador por día y uno solo de «sin leer», delante del primero del otro', () => {
  const a = msg('c', 1500), b = msg('k', 60), c = msg('c', 30), d = msg('c', 29, { deleted_at: ago(1), body: '' }), e = msg('c', 28)
  expect(kinds([a, b, c, d, e], ago(60))).toEqual(['día', `${a.id}<>`, 'día', `${b.id}<>`, 'sin leer 2', `${c.id}<`, d.id, `${e.id}>`])
  // Todo leído, o lo último es mío: sin separador
  expect(kinds([a, b], ago(0)).filter((x) => x.startsWith('sin'))).toEqual([])
  // Nunca se ha abierto: todo lo del otro está sin leer
  expect(kinds([a, b], null)).toContain('sin leer 1')
  // Lo que llega con la conversación ya abierta no se cuenta
  expect(rows([a, c, e], 'k', null, c.created_at).find((r) => r.t === 'unread')).toEqual({ t: 'unread', n: 2 })
})

test('se agrupan los del mismo a menos de diez minutos', () => {
  const a = msg('c', 40), b = msg('c', 31), c = msg('c', 20), d = msg('k', 19)
  expect(kinds([a, b, c, d], ago(0))).toEqual(['día', `${a.id}<`, `${b.id}>`, `${c.id}<>`, `${d.id}<>`])
})

test('un mensaje en una línea', () => {
  expect(summary(msg('c', 1))).toBe('Hola')
  expect(summary(msg('c', 1, { body: '', attachments: [{ path: 'x', kind: 'video' }] }))).toBe('Vídeo')
  expect(summary(msg('c', 1, { body: '', attachments: [{ ...video, about: { name: 'Dominadas', detail: 'Serie 2' } }] }))).toBe('Dominadas')
  expect(summary(msg('c', 1, { body: '', attachments: [{ path: 'x', kind: 'image' }] }))).toBe('Foto')
  expect(summary(msg('c', 1, { body: '', attachments: Array.from({ length: 3 }, () => ({ path: 'x', kind: 'image' as const })) }))).toBe('3 fotos')
  expect(summary(msg('c', 1, { body: '', attachments: [{ path: 'x', kind: 'audio', seconds: 12.4 }] }))).toBe('Nota de voz · 0:12')
  expect(summary(msg('c', 1, { body: '', deleted_at: ago(0) }))).toBe('Mensaje eliminado')
  expect(summary(msg('k', 1, { body: 'La cadera', reply_to: 'm1', at_second: 2 }))).toBe('En el vídeo: La cadera')
})

test('un vídeo caduca en su fecha; el guardado y los de antes, no', () => {
  expect(expired(video, NOW)).toBe(false)
  expect(expired(video, NOW + 2 * 86_400_000)).toBe(true)
  expect(expired({ ...video, until: null }, NOW + 1e12)).toBe(false)
  expect(expired({ path: 'k/c/a.mp4', kind: 'video' }, NOW + 1e12)).toBe(false)
})

test('qué se puede hacer con cada mensaje', () => {
  expect(actionsFor(msg('k', 14), 'k', false, NOW)).toEqual(['reply', 'copy', 'edit', 'delete'])
  expect(actionsFor(msg('k', 16), 'k', false, NOW)).toEqual(['reply', 'copy', 'delete'])
  expect(actionsFor(msg('c', 1), 'k', false, NOW)).toEqual(['reply', 'copy'])
  const v = msg('c', 1, { attachments: [video] })
  expect(actionsFor(v, 'k', false, NOW)).toEqual(['reply', 'analyse', 'copy', 'keep'])
  // Ya no entrenan juntos: solo mirar
  expect(actionsFor(v, 'k', true, NOW)).toEqual(['analyse', 'copy', 'keep'])
  // Caducado: ni se analiza ni se guarda
  expect(actionsFor({ ...v, body: '' }, 'k', false, NOW + 2 * 86_400_000)).toEqual(['reply'])
  // Un comentario de un vídeo no se edita: sale también en la lista del vídeo
  expect(actionsFor(msg('k', 1, { reply_to: v.id, at_second: 2 }), 'k', false, NOW)).toEqual(['reply', 'copy', 'delete'])
  expect(actionsFor(msg('k', 1, { deleted_at: ago(0) }), 'k', false, NOW)).toEqual([])
  // Los vídeos de antes no caducan: no hace falta guardarlos
  expect(actionsFor(msg('c', 1, { body: '', attachments: [{ path: 'k/c/a.mp4', kind: 'video' }] }), 'k', false, NOW)).toEqual(['reply', 'analyse'])
})

test('los comentarios de un vídeo, por segundo y sin los eliminados', () => {
  const at = (s: number, x: Partial<Message> = {}) => msg('k', 1, { reply_to: 'v', at_second: s, ...x })
  const a = at(6), b = at(2), other = at(1, { reply_to: 'w' }), gone = at(3, { deleted_at: ago(0) }), answer = msg('k', 1, { reply_to: 'v' })
  expect(commentsOf([a, b, other, gone, answer], 'v')).toEqual([b, a])
})

test('cómo se dice el día', () => {
  expect(dayLabel(ago(5), NOW)).toBe('Hoy')
  expect(dayLabel(ago(5), NOW, true)).toBe('17:55')
  expect(dayLabel('2027-01-19T23:59:00', NOW)).toBe('Ayer')
  expect(dayLabel('2027-01-15T10:00:00', NOW)).toBe('Viernes')
  expect(dayLabel('2027-01-05T10:00:00', NOW)).toBe('5 ene')
  expect(dayLabel('2026-12-05T10:00:00', NOW)).toBe('5 dic 2026')
})
