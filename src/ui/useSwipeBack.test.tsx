import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { useSwipeBack } from './useSwipeBack.ts'

function App() {
  useSwipeBack()
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate('/b')}>ir</button>
      <output>{useLocation().pathname}</output>
      <Routes><Route path="*" element={null} /></Routes>
    </>
  )
}
const at = () => screen.getByRole('status').textContent
function swipe(x0: number, x1: number, y1 = 200) {
  fireEvent.touchStart(window, { touches: [{ clientX: x0, clientY: 200 }] })
  fireEvent.touchEnd(window, { changedTouches: [{ clientX: x1, clientY: y1 }] })
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('desde el borde izquierdo hacia la derecha vuelve; desde el centro, corto o en vertical, no', () => {
  render(<MemoryRouter initialEntries={['/a']}><App /></MemoryRouter>)
  fireEvent.click(screen.getByText('ir'))
  for (const [x0, x1, y1] of [[100, 250], [10, 50], [10, 200, 400]] as const) {
    swipe(x0, x1, y1)
    act(() => vi.runAllTimers())
    expect(at()).toBe('/b')
  }
  swipe(10, 120)
  act(() => vi.runAllTimers())
  expect(at()).toBe('/a')
})

test('si el iPhone ya ha vuelto por su cuenta, no vuelve dos veces', () => {
  render(<MemoryRouter initialEntries={['/x', '/a', '/b']} initialIndex={2}><App /></MemoryRouter>)
  swipe(10, 120)
  act(() => { window.dispatchEvent(new PopStateEvent('popstate')); vi.runAllTimers() })
  expect(at()).toBe('/b')
})

test('en Bloques y Crear no se vuelve, ni deslizando ni con el gesto del móvil', () => {
  const made: { onclose: (() => void) | null; destroy: () => void }[] = []
  vi.stubGlobal('CloseWatcher', class { onclose: (() => void) | null = null; destroy = vi.fn(); constructor() { made.push(this) } })
  window.history.replaceState({ idx: 1 }, '')
  for (const path of ['/', '/bloques/nuevo']) {
    const { unmount } = render(<MemoryRouter initialEntries={['/x', path]} initialIndex={1}><App /></MemoryRouter>)
    swipe(10, 120)
    act(() => vi.runAllTimers())
    expect(at()).toBe(path)
    // El toque en el borde se cancela (iPhone), salvo sobre un botón
    expect(fireEvent.touchStart(document.body, { touches: [{ clientX: 10, clientY: 200 }] })).toBe(false)
    expect(fireEvent.touchStart(screen.getByText('ir'), { touches: [{ clientX: 10, clientY: 200 }] })).toBe(true)
    // En Android el «atrás» cierra el vigilante, y se pone otro
    const before = made.length
    made.at(-1)!.onclose!()
    expect(made).toHaveLength(before + 1)
    unmount()
    expect(made.at(-1)!.destroy).toHaveBeenCalled()
  }
  window.history.replaceState(null, '')
  vi.unstubAllGlobals()
})

test('con una hoja abierta, deslizar desde el borde la cierra y no sale de la pantalla', () => {
  render(<MemoryRouter initialEntries={['/a', '/b']} initialIndex={1}><App /></MemoryRouter>)
  const closed = vi.fn()
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closed() }
  window.addEventListener('keydown', onKey)
  const sheet = document.body.appendChild(document.createElement('div'))
  sheet.className = 'sheet'
  swipe(10, 120)
  act(() => vi.runAllTimers())
  expect(closed).toHaveBeenCalledOnce()
  expect(at()).toBe('/b')
  sheet.remove()
  window.removeEventListener('keydown', onKey)
})

test('con una foto o el menú de un mensaje delante, el gesto los cierra y no sale del chat', () => {
  const escape = vi.fn()
  window.addEventListener('keydown', escape)
  render(<MemoryRouter initialEntries={['/a', '/b']} initialIndex={1}><App /><div className="w-visor" /></MemoryRouter>)
  swipe(10, 120)
  act(() => vi.runAllTimers())
  expect(at()).toBe('/b')
  expect(escape).toHaveBeenCalledTimes(1)
  window.removeEventListener('keydown', escape)
})
