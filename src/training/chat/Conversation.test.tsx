import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Message } from '../../lib/chat.ts'
import { createOutbox, MediaError, type Note, type Outgoing } from '../../data/outbox.ts'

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
  prepareChatFile: vi.fn(async (f: File) => (f.type.startsWith('video/') ? { blob: f, meta: { kind: 'video' }, cut: { from: 0, to: 60 } } : { blob: f, meta: { kind: 'image' } })),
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
const deliver = vi.fn<(o: Outgoing, wanted: () => boolean, note: Note) => Promise<Message>>()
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
  // Lo que una prueba dejó sin pedir no pasa a la siguiente
  for (const f of [api.listMessages, api.getMessages, api.listReads]) f.mockReset().mockResolvedValue([])
  deliver.mockReset()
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

const file = (name: string, type: string) => new File(['x'], name, { type })
/** Elige archivos y espera a que salga la vista previa */
async function choose(view: { container: HTMLElement }, ...files: File[]) {
  fireEvent.change(view.container.querySelector('input[type=file]')!, { target: { files } })
  return within(await screen.findByRole('dialog', { name: 'Antes de enviar' }))
}
const jpg = (n = 0) => file(`${n}.jpg`, 'image/jpeg'), mp4 = (n = 0) => file(`${n}.mp4`, 'video/mp4')
/** El navegador de las pruebas no abre vídeos: se le dice lo que dura */
function lasts(seconds: number, w = 1080, h = 1920) {
  const v = document.querySelector<HTMLVideoElement>('.w-previa .w-lienzo video')!
  Object.defineProperties(v, { duration: { value: seconds }, videoWidth: { value: w }, videoHeight: { value: h } })
  fireEvent.loadedMetadata(v)
}

test('antes de enviar se ven; las fotos van juntas y cada vídeo aparte, con el texto en el último', async () => {
  const { user, view } = await open()
  const p = await choose(view, jpg(), mp4(1), mp4(2))
  expect(deliver).not.toHaveBeenCalled()
  await user.type(p.getByLabelText('Añadir un comentario'), 'Mira la cadera')
  await user.click(p.getByRole('button', { name: 'Enviar a Clara' }))
  await waitFor(() => expect(deliver).toHaveBeenCalledTimes(3))
  expect(deliver.mock.calls.map(([o]) => [o.files.map((f) => f.meta.kind).join(), o.body])).toEqual([['image', ''], ['video', ''], ['video', 'Mira la cadera']])
  expect(screen.queryByRole('dialog', { name: 'Antes de enviar' })).toBeNull()
  await user.click((await screen.findAllByRole('button', { name: 'Ver la foto' }))[0]!)
  expect(screen.getByRole('dialog', { name: 'Foto' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cerrar' }))
  expect(screen.queryByRole('dialog', { name: 'Foto' })).toBeNull()
})

test('cinco fotos se quedan en cuatro y se avisa; se puede quitar una o descartarlo todo', async () => {
  const { user, view } = await open()
  let p = await choose(view, ...[1, 2, 3, 4, 5].map(jpg))
  expect(document.querySelector('.toast')).toHaveTextContent('Se envían hasta 4 de una vez')
  expect(p.getAllByRole('button', { name: /^Foto \d/ })).toHaveLength(4)
  await user.click(p.getByRole('button', { name: 'Quitar esta' }))
  expect(p.getAllByRole('button', { name: /^Foto \d/ })).toHaveLength(3)
  await user.click(p.getByRole('button', { name: 'Descartar' }))
  expect(screen.queryByRole('dialog', { name: 'Antes de enviar' })).toBeNull()
  p = await choose(view, jpg())
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Antes de enviar' })).toBeNull()
  expect(deliver).not.toHaveBeenCalled()
})

test('un vídeo de 78 segundos entra recortado al minuto, y se elige qué minuto', async () => {
  const { user, view } = await open()
  const p = await choose(view, mp4())
  lasts(78)
  expect(p.getByText('1:00').parentElement).toHaveTextContent('1:00 · como mucho 1 minuto')
  // No se puede pasar del minuto: al alargar por el final, el principio no se mueve
  const start = p.getByRole('slider', { name: 'Mover el principio' }), end = p.getByRole('slider', { name: 'Mover el final' })
  expect(end).toHaveAttribute('aria-valuetext', '60 segundos'); expect(end).toHaveAttribute('aria-valuemax', '78')
  fireEvent.keyDown(end, { key: 'ArrowRight' })
  for (let i = 0; i < 10; i++) fireEvent.keyDown(start, { key: 'ArrowRight' })
  expect(start).toHaveAttribute('aria-valuetext', '2 segundos')
  await user.click(p.getByRole('button', { name: 'Enviar a Clara' }))
  await waitFor(() => expect(deliver).toHaveBeenCalled())
  const [f] = deliver.mock.calls[0]![0].files
  expect(f!.cut!.from).toBeCloseTo(2); expect(f!.cut!.to).toBeCloseTo(60)
  expect(f!.meta).toMatchObject({ w: 1080, h: 1920, seconds: 58 })
})

test('uno corto se envía entero; si este móvil no sabe enseñarlo, se dice y se puede enviar igual', async () => {
  const { view } = await open(), p = await choose(view, mp4())
  lasts(12)
  expect(p.getByText('0:12').parentElement).toHaveTextContent('arrastra los lados para recortar')
  fireEvent.error(document.querySelector('.w-previa .w-lienzo video')!)
  expect(p.getByText(/no puede enseñar ese vídeo/)).toBeInTheDocument()
  expect(p.getByRole('button', { name: 'Enviar a Clara' })).toBeEnabled()
})

test('el cliente dice de qué ejercicio es, y el vídeo lleva la etiqueta', async () => {
  const { user, view } = await open([], { exercises: [{ id: 'e1', name: 'Dominadas con lastre', category: 'fuerza', detail: '10 kg' }] })
  const p = await choose(view, mp4())
  await user.click(p.getByRole('button', { name: '¿De qué ejercicio es?' }))
  await user.click(within(screen.getByRole('dialog', { name: '¿De qué ejercicio es?' })).getByRole('button', { name: /Dominadas con lastre/ }))
  expect(p.getByRole('button', { name: /Dominadas con lastre/ })).toBeInTheDocument()
  await user.click(p.getByRole('button', { name: 'Enviar a Clara' }))
  expect(await screen.findByText('Dominadas con lastre')).toBeInTheDocument()
  expect(deliver.mock.calls[0]![0].files[0]!.meta.about).toEqual({ exercise_id: 'e1', name: 'Dominadas con lastre', detail: '10 kg' })
})

const video = { path: 'v60/k/c/m/0.mp4', poster: 'fijo/k/c/m/0-p.jpg', kind: 'video' as const, w: 720, h: 1280, seconds: 12.3, until: new Date(Date.now() + 9e8).toISOString(), about: { name: 'Dominadas', detail: 'Serie 2 · 10 kg' } }
test('un vídeo recibido enseña su portada, su duración y de qué ejercicio es; al tocarlo se ve', async () => {
  const { user } = await open([msg('c', 5, { body: '', attachments: [video] })])
  const b = await screen.findByRole('button', { name: 'Ver el vídeo de Dominadas' })
  await waitFor(() => expect(b.querySelector('img')).toHaveAttribute('src', `https://x/${video.poster}`))
  expect(b).toHaveTextContent('0:12'); expect(b.closest('li')).toHaveTextContent('DominadasSerie 2 · 10 kg')
  await user.click(b)
  expect(screen.getByRole('dialog', { name: 'Vídeo' }).querySelector('video')).toHaveAttribute('src', `https://x/${video.path}`)
})

test('quien lo envía ve el trozo que ha mandado, no el vídeo entero', async () => {
  URL.createObjectURL = vi.fn((b: Blob | MediaSource) => `blob:${(b as Blob).size}`)
  const reduced = { blob: new Blob(['trozo'], { type: 'video/mp4' }), poster: new Blob(['p']), meta: { kind: 'video' as const, seconds: 20 } }
  deliver.mockImplementationOnce((_o, _w, note) => { note({ files: [reduced] }); note({ progress: 0.6 }); return new Promise(() => {}) })
  const { user, view } = await open(), p = await choose(view, mp4())
  await user.click(p.getByRole('button', { name: 'Enviar a Clara' }))
  await user.click(await screen.findByRole('button', { name: /Ver el vídeo/ }))
  expect(screen.getByRole('dialog', { name: 'Vídeo' }).querySelector('video')).toHaveAttribute('src', 'blob:5')
})

test('a los 60 días queda dicho, y no se pide un archivo que ya no está', async () => {
  const old = { ...video, until: ago(5) }
  const m = msg('c', 5, { body: 'Mira', attachments: [old] })
  await open([m, msg('k', 1, { body: 'Bien', reply_to: m.id })])
  expect(screen.getAllByText('Mira')[0]!.closest('li')).toHaveTextContent('Dominadas · Serie 2 · 10 kgSe borró a los 60 días')
  expect(screen.queryByRole('button', { name: /Ver el vídeo/ })).toBeNull()
  expect(media.chatMediaUrls).not.toHaveBeenCalled()
})

test('mientras sube enseña cuánto lleva; si no cabe, dice por qué', async () => {
  let no!: (e: Error) => void
  deliver.mockImplementationOnce((_o, _w, note) => { note({ progress: 0.35 }); return new Promise((_ok, f) => { no = f }) })
  const { user, view } = await open(), p = await choose(view, mp4())
  await user.click(p.getByRole('button', { name: 'Enviar a Clara' }))
  expect(await screen.findByRole('button', { name: 'Subiendo, 35 %. Cancelar' })).toBeInTheDocument()
  no(new MediaError('Has llegado a tu tope de 1 GB. Elimina algún mensaje con vídeo.'))
  await user.click(await screen.findByRole('button', { name: /Has llegado a tu tope de 1 GB.*Reintentar/ }))
  await waitFor(() => expect(deliver).toHaveBeenCalledTimes(2))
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

test('si no se puede cargar, lo dice, deja escribir y se arregla solo al volver la red', async () => {
  api.listMessages.mockRejectedValueOnce(new Error('Failed to fetch'))
  deliver.mockReturnValue(new Promise(() => {}))
  const user = userEvent.setup()
  render(<Conversation coachId="k" clientId="c" me="k" name="Clara" onBack={back} />)
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los mensajes')
  await user.type(screen.getByLabelText('Mensaje'), 'Desde el garaje{Enter}')
  expect(row('Desde el garaje')).toBeInTheDocument()
  // Lo que llega sin verse no se da por leído
  act(() => on().message(msg('c', 0, { body: 'En vivo' })))
  expect(api.markRead).not.toHaveBeenCalled()
  api.listMessages.mockResolvedValueOnce([msg('c', 5, { body: 'Aquí estaba' })])
  act(() => on().back())
  expect(await screen.findByText('Aquí estaba')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  await waitFor(() => expect(api.markRead).toHaveBeenCalled())
})

test('y si no se arregla solo, hay un botón', async () => {
  api.listMessages.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValueOnce([msg('c', 5, { body: 'Aquí estaba' })])
  render(<Conversation coachId="k" clientId="c" me="k" name="Clara" onBack={back} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
  expect(await screen.findByText('Aquí estaba')).toBeInTheDocument()
})

test('algo que se envía antes de cargar no la da por abierta, y lo anterior se sigue pudiendo cargar', async () => {
  let load!: (l: unknown[]) => void
  api.listMessages.mockReturnValueOnce(new Promise((r) => { load = r }))
  api.listReads.mockResolvedValueOnce([{ user_id: 'k', read_at: ago(70) }])
  render(<Conversation coachId="k" clientId="c" me="k" name="Clara" onBack={back} />)
  const list = screen.getByRole('list', { name: 'Conversación con Clara' }), early = msg('k', 0, { body: 'Pronto' })
  act(() => on().message(early))
  expect(list).toHaveAttribute('aria-busy', 'true')
  await act(async () => load([...Array.from({ length: 49 }, (_, i) => msg('c', 100 - i, { body: `n${i}` })), early]))
  expect(list).toHaveAttribute('aria-busy', 'false')
  expect(list).toHaveTextContent('mensajes sin leer')
  api.listMessages.mockResolvedValueOnce([msg('c', 900, { body: 'Antiguo' })])
  fireEvent.scroll(list.parentElement!)
  expect(await screen.findByText('Antiguo')).toBeInTheDocument()
})

test('en una conversación nueva, lo que llega mirándola no sale como «sin leer»', async () => {
  const { list } = await open()
  act(() => on().message(msg('c', 0, { body: 'Primero' })))
  expect(list).toHaveTextContent('Primero')
  expect(list).not.toHaveTextContent('sin leer')
})

test('si eliminan en vivo un mensaje citado que no está cargado, la cita lo dice', async () => {
  const far = msg('c', 9000, { body: 'De hace un mes' })
  api.getMessages.mockResolvedValueOnce([far])
  await open([...Array.from({ length: 49 }, (_, i) => msg('c', 500 - i)), msg('k', 5, { body: 'A', reply_to: far.id })])
  expect(await screen.findByText('De hace un mes')).toBeInTheDocument()
  act(() => on().message({ ...far, body: '', deleted_at: ago(0) }))
  expect(screen.queryByText('De hace un mes')).toBeNull()
  expect(row('A')).toHaveTextContent('Mensaje eliminado')
})

test('con teclado: un botón en cada mensaje abre sus opciones, y al cerrar se vuelve a él', async () => {
  const { user } = await open([msg('c', 5, { body: 'Hola' }), msg('c', 4, { body: '', deleted_at: ago(1) })])
  const button = screen.getByRole('button', { name: 'Opciones del mensaje' })
  button.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('dialog', { name: 'Opciones del mensaje' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Opciones del mensaje' })).toBeNull()
  expect(button).toHaveFocus()
})

test('el lector de pantalla dice lo que llega, no lo que ya estaba ni lo propio', async () => {
  await open([msg('c', 5, { body: 'De antes' })])
  const said = screen.getByRole('log')
  expect(said).toBeEmptyDOMElement()
  act(() => on().message(msg('c', 0, { body: 'Nuevo' })))
  expect(said).toHaveTextContent('Clara: Nuevo')
  act(() => on().message(msg('k', 0, { body: 'Mío' })))
  expect(said).not.toHaveTextContent('Mío')
})

test('con 50 justos no hay nada más arriba, y lo siguiente que llega no mueve la lista', async () => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.querySelectorAll('li[data-id]').length * 40 })
  const { list } = await open(Array.from({ length: 50 }, (_, i) => msg('c', 500 - i, { body: `n${i}` })))
  const box = list.parentElement!
  box.scrollTop = 30
  await act(async () => { fireEvent.scroll(box) })
  act(() => on().message(msg('c', 0, { body: 'Nuevo' })))
  expect(box.scrollTop).toBe(30)
})

test('sin conexión no se pierde lo que se estaba editando', async () => {
  const { user } = await open([msg('k', 2, { body: 'Ocho series' })])
  await user.click(within(menuOf('Ocho series')).getByRole('menuitem', { name: 'Editar' }))
  const field = screen.getByLabelText('Mensaje')
  await user.type(field, ' y media')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await user.click(screen.getByRole('button', { name: 'Guardar el cambio' }))
  expect(api.editMessage).not.toHaveBeenCalled()
  expect(field).toHaveValue('Ocho series y media')
  expect(document.querySelector('.toast')).toHaveTextContent('Sin conexión')
})

test('Escape cierra la foto aunque el foco esté en otro sitio', async () => {
  const { user } = await open([msg('c', 5, { body: '', attachments: [{ path: 'k/c/a.jpg', kind: 'image' }] })])
  await waitFor(() => expect(document.querySelector('.w-medio img')).toHaveAttribute('src'))
  await user.click(screen.getByRole('button', { name: 'Ver la foto' }))
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
  expect(screen.queryByRole('dialog', { name: 'Foto' })).toBeNull()
})
