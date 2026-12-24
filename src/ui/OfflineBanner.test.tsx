import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ list: [] as unknown[], send: vi.fn(), toast: vi.fn(), outbox: vi.fn(async () => {}), sessions: [] as unknown[], flush: vi.fn(), refused: [] as unknown[], lost: [] as unknown[] }))
vi.mock('../data/pendingQueue.ts', () => ({
  onPendingChange: (cb: () => void) => { addEventListener('pendientes', cb); return () => removeEventListener('pendientes', cb) },
}))
vi.mock('../training/pendingSessions.ts', () => ({ pendingSessions: { list: () => m.sessions, flush: m.flush, refused: () => m.lost, forget: () => { m.lost = []; dispatchEvent(new Event('pendientes')) } } }))
vi.mock('../data/pendingAscents.ts', () => ({
  pendingAscents: () => m.list,
  sendPending: m.send,
  refusedAscents: () => m.refused,
  forgetRefused: () => { m.refused = []; dispatchEvent(new Event('pendientes')) },
}))
vi.mock('../data/chat.ts', () => ({ outbox: m.outbox }))
vi.mock('./toast.ts', () => ({ toast: m.toast }))
const { OfflineBanner } = await import('./OfflineBanner.tsx')

beforeEach(() => { m.send.mockResolvedValue({ sent: 0, refused: 0 }); m.flush.mockResolvedValue({ sent: 0, refused: 0 }) })
afterEach(() => { vi.restoreAllMocks(); m.list = []; m.sessions = []; m.refused = []; m.lost = [] })

test('sin conexión dice cuántos quedan por enviar; al volver los envía y lo cuenta', async () => {
  const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  m.list = [1, 2]
  m.send.mockImplementation(async () => { m.list = []; m.refused = [{ name: 'Techo' }]; dispatchEvent(new Event('pendientes')); return { sent: 1, refused: 1 } })
  render(<OfflineBanner userId="ana" />)
  expect(screen.getByRole('status')).toHaveTextContent('Sin conexión · 2 bloques hechos por enviar')
  expect(m.send).not.toHaveBeenCalled()
  line.mockReturnValue(true)
  await act(async () => { dispatchEvent(new Event('online')) })
  expect(m.toast).toHaveBeenCalledWith('Ya está enviado: 1 bloque hecho')
  // Lo rechazado se queda dicho hasta que se lee
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo apuntar «Techo»')
  await userEvent.click(screen.getByRole('button', { name: 'Entendido' }))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('las sesiones de entreno sin enviar se cuentan aparte y se envían igual', async () => {
  const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  m.list = [1]
  m.sessions = [1]
  m.send.mockImplementation(async () => { m.list = []; dispatchEvent(new Event('pendientes')); return { sent: 1, refused: 0 } })
  m.flush.mockImplementation(async () => { m.sessions = []; m.lost = [1]; dispatchEvent(new Event('pendientes')); return { sent: 0, refused: 1 } })
  render(<OfflineBanner userId="ana" />)
  expect(screen.getByRole('status')).toHaveTextContent('Sin conexión · 1 bloque hecho y 1 sesión por enviar')
  line.mockReturnValue(true)
  await act(async () => { dispatchEvent(new Event('online')) })
  expect(m.toast).toHaveBeenCalledWith('Ya está enviado: 1 bloque hecho')
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo guardar 1 sesión de entreno.')
})

test('los mensajes del chat que quedaron por enviar salen al abrir la app, sin entrar en el chat', async () => {
  const { rerender } = render(<OfflineBanner />)
  await act(async () => {})
  expect(m.outbox).not.toHaveBeenCalled()
  rerender(<OfflineBanner userId="ana" />)
  await vi.waitFor(() => expect(m.outbox).toHaveBeenCalledWith('ana'))
})

test('lo que no se pudo apuntar sigue dicho al volver a abrir la app, también sin nombre', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  m.refused = [{ name: 'Techo' }, { name: 'Diedro' }, {}]
  render(<OfflineBanner userId="ana" />)
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo apuntar «Techo», «Diedro» y un bloque sin nombre')
  await userEvent.click(screen.getByRole('button', { name: 'Entendido' }))
  expect(screen.queryByRole('alert')).toBeNull()
})
