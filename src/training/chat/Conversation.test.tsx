import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Message } from '../../lib/chat.ts'
import { createOutbox, type Outgoing } from '../../data/outbox.ts'

type On = { message(m: Message): void; read(u: string, at: string): void; typing(w: string | null): void; back(): void }
const live = vi.hoisted(() => ({ on: null as unknown, typing: vi.fn(), box: null as unknown }))
const api = vi.hoisted(() => ({
  PAGE: 50,
  listMessages: vi.fn(async (..._a: unknown[]) => [] as unknown[]), getMessages: vi.fn(async (..._a: unknown[]) => [] as unknown[]),
  listReads: vi.fn(async () => [] as unknown[]), markRead: vi.fn(async (..._a: unknown[]) => {}),
  editMessage: vi.fn(async (..._a: unknown[]) => {}), deleteMessage: vi.fn(async (..._a: unknown[]) => {}), reactMessage: vi.fn(async (..._a: unknown[]) => {}),
  watchChat: vi.fn((_k: string, _c: string, on: unknown) => { live.on = on; return { typing: live.typing, stop: vi.fn() } }),
  outbox: vi.fn(async () => live.box),
}))
vi.mock('../../data/chat.ts', () => api)
const media = vi.hoisted(() => ({
  prepareChatFile: vi.fn(async (f: File) => ({ blob: f, meta: { kind: f.type.startsWith('video/') ? 'video' : 'image' } })),
  chatMediaUrls: vi.fn(async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `https://x/${p}`]))),
}))
vi.mock('../../data/chatMedia.ts', () => media)
const { Conversation } = await import('./Conversation.tsx')

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
let n = 0
const msg = (sender_id: string, min: number, x: Partial<Message> = {}): Message => ({
  id: `m${++n}`, coach_id: 'k', client_id: 'c', sender_id, session_log_id: null, body: 'Hola', attachments: [], created_at: ago(min),
  reply_to: null, at_second: null, edited_at: null, deleted_at: null, coach_reaction: null, client_reaction: null, ...x,
})
const deliver = vi.fn<(o: Outgoing) => Promise<Message>>()
const on = () => live.on as On
const back = vi.fn()

/** Quien mira es el entrenador (k) */
async function open(list: Message[] = [], props: Partial<Parameters<typeof Conversation>[0]> = {}) {
  api.listMessages.mockResolvedValueOnce(list)
  const view = render(<Conversation coachId="k" clientId="c" me="k" name="Clara" onBack={back} {...props} />)
  await waitFor(() => expect(screen.getByRole('list', { name: 'Conversación con Clara' })).toHaveAttribute('aria-busy', 'false'))
  return { user: userEvent.setup(), view, list: screen.getByRole('list', { name: 'Conversación con Clara' }) }
}
const row = (text: string) => screen.getByText(text).closest('li')!
const menuOf = (text: string) => { fireEvent.contextMenu(row(text)); return screen.getByRole('dialog', { name: 'Opciones del mensaje' }) }

beforeEach(async () => {
  vi.clearAllMocks()
  localStorage.clear()
  const saved = new Map<string, Outgoing>()
  deliver.mockImplementation(async (o) => msg(o.sender_id, 0, { id: o.id, body: o.body, reply_to: o.reply_to, session_log_id: o.session_log_id, attachments: o.files.map((f, i) => ({ ...f.meta, path: `k/c/${o.id}-${i}.jpg` })) }))
  const box = createOutbox({ all: async () => [...saved.values()], put: async (o) => { saved.set(o.id, o) }, delete: async (id) => { saved.delete(id) } }, deliver)
  await box.open('k')
  live.box = box
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => { vi.restoreAllMocks() })

test('separados por días, con su hora y la marca de sin leer; abrirla la da por leída', async () => {
  const last = msg('c', 5, { body: 'Nuevo' })
  api.listReads.mockResolvedValueOnce([{ user_id: 'k', read_at: ago(60) }])
  const onRead = vi.fn()
  const { list } = await open([msg('c', 3000, { body: 'Viejo' }), last], { onRead })
  expect(list).toHaveTextContent(/Viejo.*1 mensaje sin leer.*Nuevo/)
  await waitFor(() => expect(api.markRead).toHaveBeenCalledWith('k', 'c', last.created_at))
  await waitFor(() => expect(onRead).toHaveBeenCalled())
  // Lo que llega con ella abierta no se cuenta como «sin leer»
  act(() => on().message(msg('c', 0, { body: 'Otro' })))
  expect(list).toHaveTextContent('Otro')
  expect(list).toHaveTextContent('1 mensaje sin leer')
})

test('✓ enviado y ✓✓ leído, según hasta dónde haya leído el otro', async () => {
  api.listReads.mockResolvedValueOnce([{ user_id: 'c', read_at: ago(10) }])
  await open([msg('k', 20, { body: 'Uno' }), msg('k', 5, { body: 'Dos' })])
  expect(within(row('Uno')).getByRole('img', { name: 'Leído' })).toBeInTheDocument()
  expect(within(row('Dos')).getByRole('img', { name: 'Enviado' })).toBeInTheDocument()
  act(() => on().read('c', ago(0)))
  expect(within(row('Dos')).getByRole('img', { name: 'Leído' })).toBeInTheDocument()
})

test('escribir y enviar: sale con su reloj, dos toques mandan uno y el campo se vacía', async () => {
  let done!: () => void
  deliver.mockImplementationOnce((o) => new Promise((r) => { done = () => r(msg('k', 0, { id: o.id, body: o.body })) }))
  const { user } = await open()
  const field = screen.getByLabelText('Mensaje')
  await user.type(field, 'Muy bien')
  expect(live.typing).toHaveBeenCalledWith('escribiendo')
  const send = screen.getByRole('button', { name: 'Enviar' })
  fireEvent.click(send); fireEvent.click(send)
  expect(within(row('Muy bien')).getByRole('img', { name: 'Pendiente de enviar' })).toBeInTheDocument()
  expect(field).toHaveValue('')
  await act(async () => done())
  expect(deliver).toHaveBeenCalledTimes(1)
  // Llega también en vivo: no se repite
  act(() => on().message(msg('k', 0, { id: deliver.mock.calls[0]![0].id, body: 'Muy bien' })))
  expect(screen.getAllByText('Muy bien')).toHaveLength(1)
  expect(within(row('Muy bien')).getByRole('img', { name: 'Enviado' })).toBeInTheDocument()
})

test('si no se admite se dice, y se puede reintentar', async () => {
  deliver.mockRejectedValueOnce({ code: '42501', message: 'x' })
  const { user } = await open()
  await user.type(screen.getByLabelText('Mensaje'), 'Hola{Enter}')
  await user.click(await screen.findByRole('button', { name: /Reintentar/ }))
  await waitFor(() => expect(within(row('Hola')).getByRole('img', { name: 'Enviado' })).toBeInTheDocument())
})

test('responder a un mensaje manda a cuál y enseña la cita', async () => {
  const q = msg('c', 5, { body: '¿Así?' })
  const { user } = await open([q])
  await user.click(within(menuOf('¿Así?')).getByRole('menuitem', { name: 'Responder' }))
  expect(screen.getByText('Respondes a Clara')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Mensaje'), 'Sí{Enter}')
  expect(deliver.mock.calls[0]![0]).toMatchObject({ reply_to: q.id, body: 'Sí' })
  expect(screen.queryByText('Respondes a Clara')).toBeNull()
  expect(within(row('Sí')).getByRole('button', { name: /Clara.*¿Así\?/ })).toBeInTheDocument()
})

test('la cita de un mensaje que no está cargado se pide; la de uno eliminado lo dice', async () => {
  api.getMessages.mockResolvedValueOnce([msg('c', 9000, { id: 'lejos', body: 'De hace un mes' })])
  const gone = msg('c', 8, { body: '', deleted_at: ago(1) })
  await open([gone, msg('k', 5, { body: 'A', reply_to: 'lejos' }), msg('k', 4, { body: 'B', reply_to: gone.id })])
  expect(await screen.findByText('De hace un mes')).toBeInTheDocument()
  expect(api.getMessages).toHaveBeenCalledWith(['lejos'])
  expect(row('B')).toHaveTextContent('Mensaje eliminado')
})

test('sin conexión lo dice la cabecera', async () => {
  await open([msg('c', 5, { body: 'Hola' })])
  const on = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  act(() => { dispatchEvent(new Event('offline')) })
  expect(screen.getByText('Sin conexión')).toBeInTheDocument()
  on.mockReturnValue(true)
  act(() => { dispatchEvent(new Event('online')) })
  expect(screen.queryByText('Sin conexión')).toBeNull()
  on.mockRestore()
})

test('la cabecera solo es un botón si lleva a algún sitio', async () => {
  await open([msg('c', 5, { body: 'Hola' })])
  expect(screen.getByRole('heading', { name: 'Clara' }).closest('button')).toBeNull()
})

test('editar cambia el texto y enseña «Editado»', async () => {
  const m = msg('k', 2, { body: 'Ocho series' })
  const { user } = await open([m])
  await user.click(within(menuOf('Ocho series')).getByRole('menuitem', { name: 'Editar' }))
  const field = screen.getByLabelText('Mensaje')
  expect(field).toHaveValue('Ocho series')
  await user.clear(field)
  await user.type(field, 'Seis series')
  await user.click(screen.getByRole('button', { name: 'Guardar el cambio' }))
  expect(api.editMessage).toHaveBeenCalledWith(m.id, 'Seis series')
  await waitFor(() => expect(row('Seis series')).toHaveTextContent('Editado'))
  expect(field).toHaveValue('')
})

test('eliminar pide confirmación y deja el hueco', async () => {
  const m = msg('k', 2, { body: 'Ups' })
  const { user, list } = await open([m])
  await user.click(within(menuOf('Ups')).getByRole('menuitem', { name: 'Eliminar' }))
  expect(api.deleteMessage).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Eliminar para los dos' }))
  expect(api.deleteMessage).toHaveBeenCalledWith(m)
  await waitFor(() => expect(list).toHaveTextContent('Eliminaste este mensaje'))
  expect(list).not.toHaveTextContent('Ups')
})

test('reaccionar, y otra vez con lo mismo la quita', async () => {
  const m = msg('c', 2, { body: 'Hecho' })
  const { user } = await open([m])
  await user.click(within(menuOf('Hecho')).getByRole('button', { name: 'Reaccionar con 💪' }))
  expect(api.reactMessage).toHaveBeenLastCalledWith(m.id, '💪')
  await waitFor(() => expect(within(row('Hecho')).getByLabelText('Reacciones: 💪')).toBeInTheDocument())
  await user.click(within(menuOf('Hecho')).getByRole('button', { name: 'Reaccionar con 💪' }))
  expect(api.reactMessage).toHaveBeenLastCalledWith(m.id, null)
  await waitFor(() => expect(screen.queryByLabelText('Reacciones: 💪')).toBeNull())
})

test('si la base no deja cambiarlo, vuelve a como estaba', async () => {
  api.reactMessage.mockRejectedValueOnce(new Error('No se pudo reaccionar'))
  const { user } = await open([msg('c', 2, { body: 'Hecho' })])
  await user.click(within(menuOf('Hecho')).getByRole('button', { name: 'Reaccionar con 🔥' }))
  await waitFor(() => expect(screen.queryByLabelText('Reacciones: 🔥')).toBeNull())
  expect(document.querySelector('.toast')).toHaveTextContent('No se pudo reaccionar')
})

test('un cambio que llega en vivo a medias se junta con lo que había', async () => {
  const m = msg('c', 2, { body: 'Largo' })
  await open([m])
  act(() => on().message({ id: m.id, coach_id: 'k', client_id: 'c', created_at: m.created_at, coach_reaction: '👏' } as Message))
  expect(within(row('Largo')).getByLabelText('Reacciones: 👏')).toBeInTheDocument()
})

test('hasta cuatro fotos van juntas y cada vídeo aparte', async () => {
  const { user, view } = await open()
  const file = (name: string, type: string) => new File(['x'], name, { type })
  await user.upload(view.container.querySelector<HTMLInputElement>('input[type=file]')!, [file('a.jpg', 'image/jpeg'), file('b.jpg', 'image/jpeg'), file('v.mp4', 'video/mp4')])
  await waitFor(() => expect(deliver).toHaveBeenCalledTimes(2))
  expect(deliver.mock.calls.map(([o]) => o.files.map((f) => f.meta.kind))).toEqual([['image', 'image'], ['video']])
  await user.click((await screen.findAllByRole('button', { name: 'Ver la foto' }))[0]!)
  expect(screen.getByRole('dialog', { name: 'Foto' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cerrar' }))
  expect(screen.queryByRole('dialog', { name: 'Foto' })).toBeNull()
})

test('sobre una sesión: se dice al escribir y en el mensaje', async () => {
  const onReplied = vi.fn()
  const { user } = await open([], { reply: { id: 'L1', label: '«Dedos» del 4 ene' }, onReplied, sessionLabel: () => '«Dedos» del 4 ene' })
  expect(screen.getByText('«Dedos» del 4 ene')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Mensaje'), 'Bien{Enter}')
  expect(deliver.mock.calls[0]![0].session_log_id).toBe('L1')
  expect(onReplied).toHaveBeenCalled()
  expect(row('Bien')).toHaveTextContent('Sobre «Dedos» del 4 ene')
})

test('ya no entrenan juntos: sin barra, con su frase, y solo copiar', async () => {
  await open([msg('k', 2, { body: 'Adiós' })], { readOnly: true })
  expect(screen.getByText('Ya no entrenáis juntos. Solo se puede leer.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Mensaje')).toBeNull()
  const menu = menuOf('Adiós')
  expect(within(menu).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Copiar'])
  expect(within(menu).queryByRole('group', { name: 'Reaccionar' })).toBeNull()
})

test('al llegar arriba se cargan los anteriores sin que se mueva lo que se lee', async () => {
  // jsdom no mide: 40 px por mensaje
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.querySelectorAll('li[data-id]').length * 40 })
  const page = Array.from({ length: 50 }, (_, i) => msg('c', 500 - i, { body: `n${i}` }))
  const { list } = await open(page)
  const older = [msg('c', 900, { body: 'Antiguo 1' }), msg('c', 899, { body: 'Antiguo 2' })]
  api.listMessages.mockResolvedValueOnce(older)
  const box = list.parentElement!
  box.scrollTop = 30
  fireEvent.scroll(box); fireEvent.scroll(box)
  await screen.findByText('Antiguo 1')
  expect(api.listMessages).toHaveBeenLastCalledWith('k', 'c', page[0]!.created_at)
  expect(box.scrollTop).toBe(30 + 80)
  // Vinieron menos de 50: no queda nada más arriba
  box.scrollTop = 0
  fireEvent.scroll(box)
  expect(api.listMessages).toHaveBeenCalledTimes(2)
})

test('al volver a la app se pide lo que falta; si falta más de una página, se empieza por la última', async () => {
  await open([msg('c', 500, { body: 'Antes' })])
  api.listMessages.mockResolvedValueOnce([msg('c', 1, { body: 'Mientras no estabas' })])
  act(() => on().back())
  expect(await screen.findByText('Mientras no estabas')).toBeInTheDocument()
  expect(screen.getByText('Antes')).toBeInTheDocument()
  api.listMessages.mockResolvedValueOnce(Array.from({ length: 50 }, (_, i) => msg('c', 0, { body: `x${i}` })))
  act(() => on().back())
  expect(await screen.findByText('x49')).toBeInTheDocument()
  expect(screen.queryByText('Antes')).toBeNull()
})

test('«escribiendo…» sustituye al subtítulo, y se vuelve con la flecha', async () => {
  const { user } = await open([], { subtitle: 'Fuerza, semana 2' })
  expect(screen.getByText('Fuerza, semana 2')).toBeInTheDocument()
  act(() => on().typing('escribiendo'))
  expect(screen.getByText('escribiendo…')).toBeInTheDocument()
  act(() => on().typing(null))
  await user.click(screen.getByRole('button', { name: 'Volver' }))
  expect(back).toHaveBeenCalled()
})

test('lo que se deja a medio escribir sigue ahí al volver', async () => {
  const { user, view } = await open()
  await user.type(screen.getByLabelText('Mensaje'), 'A medias')
  view.unmount()
  await open()
  expect(screen.getByLabelText('Mensaje')).toHaveValue('A medias')
})
