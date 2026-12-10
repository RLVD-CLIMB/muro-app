import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const push = vi.hoisted(() => ({ pushState: vi.fn(async () => 'apagados'), enablePush: vi.fn(async () => 'encendidos'), disablePush: vi.fn(async () => 'apagados') }))
vi.mock('../data/push.ts', () => push)
const { PushToggle } = await import('./PushToggle.tsx')

test('cada persona activa y quita sus avisos', async () => {
  const user = userEvent.setup()
  render(<PushToggle />)
  const box = await screen.findByRole('checkbox', { hidden: true })
  await user.click(screen.getByText('Avisos en el móvil'))
  await user.click(box)
  expect(push.enablePush).toHaveBeenCalled()
  await vi.waitFor(() => expect(box).toBeChecked())
  await user.click(box)
  expect(push.disablePush).toHaveBeenCalled()
})

test('sin configurar en el servidor no se enseña nada', async () => {
  push.pushState.mockResolvedValueOnce('sin-configurar')
  const { container } = render(<PushToggle />)
  await Promise.resolve()
  expect(container).toBeEmptyDOMElement()
})
