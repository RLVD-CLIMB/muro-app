import { fireEvent, render } from '@testing-library/react'
import { EdgeSwipe } from './EdgeSwipe.tsx'

function drag(el: Element, from: number, to: number) {
  fireEvent.pointerDown(el, { clientX: from, pointerId: 1 })
  fireEvent.pointerUp(el, { clientX: to, pointerId: 1 })
}

test('arrastrar desde un borde hacia dentro cambia de bloque; un toque o hacia fuera no', () => {
  const onStep = vi.fn()
  const { container } = render(<EdgeSwipe onStep={onStep} />)
  const [left, right] = container.querySelectorAll('.edge-swipe')
  drag(left!, 5, 100)
  expect(onStep).toHaveBeenLastCalledWith(-1)
  drag(right!, 300, 200)
  expect(onStep).toHaveBeenLastCalledWith(1)
  onStep.mockClear()
  drag(left!, 5, 20)
  drag(left!, 100, 5)
  drag(right!, 300, 400)
  expect(onStep).not.toHaveBeenCalled()
})

test('touchstart en el borde se cancela para que no dispare el gesto de volver atrás', () => {
  const { container } = render(<EdgeSwipe onStep={vi.fn()} />)
  const ev = new Event('touchstart', { bubbles: true, cancelable: true })
  container.querySelector('.edge-swipe')!.dispatchEvent(ev)
  expect(ev.defaultPrevented).toBe(true)
})
