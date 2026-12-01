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
  render(<MemoryRouter><App /></MemoryRouter>)
  fireEvent.click(screen.getByText('ir'))
  for (const [x0, x1, y1] of [[100, 250], [10, 50], [10, 200, 400]] as const) {
    swipe(x0, x1, y1)
    act(() => vi.runAllTimers())
    expect(at()).toBe('/b')
  }
  swipe(10, 120)
  act(() => vi.runAllTimers())
  expect(at()).toBe('/')
})

test('si el iPhone ya ha vuelto por su cuenta, no vuelve dos veces', () => {
  render(<MemoryRouter initialEntries={['/', '/a', '/b']} initialIndex={2}><App /></MemoryRouter>)
  swipe(10, 120)
  act(() => { window.dispatchEvent(new PopStateEvent('popstate')); vi.runAllTimers() })
  expect(at()).toBe('/b')
})
