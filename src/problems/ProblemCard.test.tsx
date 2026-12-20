import { act, fireEvent, render, screen } from '@testing-library/react'
import { ProblemCard } from './ProblemCard.tsx'

const card = (open: boolean) => (
  <ProblemCard open={open} onOpen={() => {}} onStep={() => {}} head={<h2>Bloque</h2>}><p>Contenido</p></ProblemCard>
)

type Animation = { onfinish: (() => void) | null; cancel: () => void }
let running: Animation[] = []
/** Qué había en la ficha en el momento de cancelar cada animación */
let cancelledWith: boolean[] = []
const animate = vi.fn(() => {
  const a: Animation = { onfinish: null, cancel: () => { cancelledWith.push(document.body.textContent!.includes('Contenido')) } }
  running.push(a)
  return a
})

beforeEach(() => {
  running = []
  cancelledWith = []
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

/** La ficha «mide» algo distinto cada vez que se le pregunta, como en mitad de una animación */
function changingHeight() {
  let h = 100
  const spy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => (h += 7))
  return () => spy.mockRestore()
}

test('cerrada no se anima nunca: está en el flujo y movería el muro, que volvería a pintar', () => {
  const restore = changingHeight()
  const view = render(card(false))
  for (let i = 0; i < 5; i++) view.rerender(card(false))
  expect(animate).not.toHaveBeenCalled()
  restore()
})

test('abierta, mientras una animación sigue en marcha no se encadena otra', () => {
  const restore = changingHeight()
  const view = render(card(false))
  view.rerender(card(true))
  for (let i = 0; i < 5; i++) view.rerender(card(true))
  expect(animate).toHaveBeenCalledTimes(1)
  act(() => running[0]!.onfinish?.())
  view.rerender(card(true))
  expect(animate).toHaveBeenCalledTimes(2)
  restore()
})

test('la animación de bajar no se suelta hasta que lo de dentro ya no está: si no, reaparecería un instante', () => {
  const view = render(card(true))
  view.rerender(card(false))
  act(() => running.at(-1)!.onfinish?.())
  expect(cancelledWith).toEqual([false])
})

test('la ficha se mueve entera (transform), sin cambiar de alto en cada fotograma', () => {
  const restore = changingHeight()
  const view = render(card(false))
  view.rerender(card(true))
  view.rerender(card(false))
  const keyframes = (animate.mock.calls as unknown as [Keyframe[]][]).flatMap(([frames]) => frames)
  expect(keyframes.length).toBeGreaterThan(2)
  for (const frame of keyframes) expect(Object.keys(frame)).toEqual(['transform'])
  restore()
})

const touch = (y: number) => ({ touches: [{ clientX: 100, clientY: y }] })

describe('cerrar arrastrando hacia abajo desde cualquier punto', () => {
  const setup = () => {
    const onOpen = vi.fn()
    render(<ProblemCard open onOpen={onOpen} onStep={() => {}} head={<h2>Bloque</h2>}><p>Contenido</p></ProblemCard>)
    return { onOpen, body: screen.getByText('Contenido') }
  }
  const drag = (el: Element, from: number, to: number) => {
    fireEvent.touchStart(el, touch(from)); fireEvent.touchMove(el, touch(to)); fireEvent.touchEnd(el)
  }

  test('con la lista arriba del todo, cierra', () => {
    const { onOpen, body } = setup()
    drag(body, 100, 160)
    expect(onOpen).toHaveBeenCalledWith(false)
  })

  test('con la lista desplazada, ese arrastre solo la sube y no cierra', () => {
    const { onOpen, body } = setup()
    const more = body.closest('.card-more')! as HTMLElement
    Object.defineProperties(more, { scrollHeight: { value: 500 }, clientHeight: { value: 200 }, scrollTop: { value: 120, writable: true } })
    more.style.overflowY = 'auto'
    drag(body, 100, 160)
    expect(onOpen).not.toHaveBeenCalled()
    // Ya arriba del todo, un arrastre nuevo sí cierra
    more.scrollTop = 0
    drag(body, 100, 160)
    expect(onOpen).toHaveBeenCalledWith(false)
  })

  test('un arrastre corto o hacia arriba no cierra', () => {
    const { onOpen, body } = setup()
    drag(body, 100, 110)
    drag(body, 100, 40)
    expect(onOpen).not.toHaveBeenCalled()
  })
})
