import { act, render, screen } from '@testing-library/react'
import { ProblemCard } from './ProblemCard.tsx'

const card = (open: boolean) => (
  <ProblemCard open={open} onOpen={() => {}} onStep={() => {}} head={<h2>Bloque</h2>}><p>Contenido</p></ProblemCard>
)

type Animation = { onfinish: (() => void) | null; cancel: () => void }
let running: Animation[] = []
const animate = vi.fn(() => { const a: Animation = { onfinish: null, cancel: () => {} }; running.push(a); return a })

beforeEach(() => {
  running = []
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value: animate })
})
afterEach(() => { delete (Element.prototype as unknown as { animate?: unknown }).animate })

test('al cerrar, el contenido sigue mientras la ficha baja y se quita al terminar', () => {
  const view = render(card(true))
  expect(screen.getByText('Contenido')).toBeInTheDocument()
  view.rerender(card(false))
  expect(screen.getByText('Contenido')).toBeInTheDocument()
  expect(animate).toHaveBeenCalled()
  act(() => running.at(-1)!.onfinish?.())
  expect(screen.queryByText('Contenido')).not.toBeInTheDocument()
})

test('sin animaciones en el navegador, se cierra al momento', () => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate
  const view = render(card(true))
  view.rerender(card(false))
  expect(screen.queryByText('Contenido')).not.toBeInTheDocument()
})
