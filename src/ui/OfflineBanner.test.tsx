import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ list: [] as unknown[], send: vi.fn(), toast: vi.fn() }))
vi.mock('../data/pendingAscents.ts', () => ({
  pendingAscents: () => m.list,
  sendPending: m.send,
  onPendingChange: (cb: () => void) => { addEventListener('pendientes', cb); return () => removeEventListener('pendientes', cb) },
}))
vi.mock('./toast.ts', () => ({ toast: m.toast }))
const { OfflineBanner } = await import('./OfflineBanner.tsx')

afterEach(() => { vi.restoreAllMocks(); m.list = [] })

test('sin conexión dice cuántos quedan por enviar; al volver los envía y lo cuenta', async () => {
  const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  m.list = [1, 2]
  m.send.mockImplementation(async () => { m.list = []; dispatchEvent(new Event('pendientes')); return { sent: 1, refused: 1 } })
  render(<OfflineBanner userId="ana" />)
  expect(screen.getByRole('status')).toHaveTextContent('Sin conexión · 2 bloques hechos por enviar')
  expect(m.send).not.toHaveBeenCalled()
  line.mockReturnValue(true)
  await act(async () => { dispatchEvent(new Event('online')) })
  expect(m.toast).toHaveBeenCalledWith('Ya está enviado: 1 bloque hecho')
  // Lo rechazado se queda dicho hasta que se lee
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo apuntar 1 bloque hecho')
  await userEvent.click(screen.getByRole('button', { name: 'Entendido' }))
  expect(screen.queryByRole('alert')).toBeNull()
})
