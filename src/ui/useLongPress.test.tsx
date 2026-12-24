import { act, fireEvent, render, screen } from '@testing-library/react'
import { useLongPress } from './useLongPress.ts'

const open = vi.fn(), tap = vi.fn()
function Row() { const press = useLongPress(open); return <button type="button" {...press} onClick={tap}>Fila</button> }
const row = () => screen.getByRole('button')
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); render(<Row />) })
afterEach(() => vi.useRealTimers())

test('mantener pulsado abre el menú y al soltar no pulsa la fila', () => {
  fireEvent.pointerDown(row(), { clientX: 100, clientY: 100 })
  act(() => vi.advanceTimersByTime(500))
  expect(open).toHaveBeenCalledTimes(1)
  fireEvent.contextMenu(row()) // Android lo manda además: no se abre dos veces
  fireEvent.pointerUp(row())
  fireEvent.click(row())
  expect(open).toHaveBeenCalledTimes(1)
  expect(tap).not.toHaveBeenCalled()
  // El toque siguiente ya es normal
  fireEvent.pointerDown(row(), { clientX: 100, clientY: 100 })
  fireEvent.pointerUp(row())
  fireEvent.click(row())
  expect(tap).toHaveBeenCalledTimes(1)
})

test('un toque corto, o mover el dedo para bajar por la lista, no lo abre', () => {
  fireEvent.pointerDown(row(), { clientX: 100, clientY: 100 })
  fireEvent.pointerUp(row())
  fireEvent.click(row())
  act(() => vi.advanceTimersByTime(500))
  expect(tap).toHaveBeenCalledTimes(1)
  fireEvent.pointerDown(row(), { clientX: 100, clientY: 100 })
  fireEvent.pointerMove(row(), { clientX: 100, clientY: 130 })
  act(() => vi.advanceTimersByTime(500))
  expect(open).not.toHaveBeenCalled()
})

test('el botón derecho también lo abre', () => {
  fireEvent.contextMenu(row())
  expect(open).toHaveBeenCalledTimes(1)
})
