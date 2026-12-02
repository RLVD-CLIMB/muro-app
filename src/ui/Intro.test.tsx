import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Intro, INTRO_MS } from './Intro.tsx'

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => vi.useRealTimers())

test('sube el grado de 5 a 7B, se escribe el nombre y a los pocos segundos desaparece', () => {
  const { container } = render(<Intro />)
  expect(container.querySelector('.intro')).toBeInTheDocument()
  expect(screen.getByText('5')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(1500) })
  expect(screen.getByText('7B')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Spraywall' })).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(INTRO_MS) })
  expect(container.querySelector('.intro')).not.toBeInTheDocument()
})

test('tocar la pantalla la salta', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const { container } = render(<Intro />)
  await user.click(container.querySelector('.intro')!)
  expect(container.querySelector('.intro')).not.toBeInTheDocument()
})
