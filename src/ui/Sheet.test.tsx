import { fireEvent, render, screen } from '@testing-library/react'
import { Sheet } from './Sheet.tsx'

function setup() {
  const onClose = vi.fn()
  render(<Sheet title="Guardar" onClose={onClose}><input aria-label="Nombre" /></Sheet>)
  const sheet = screen.getByRole('dialog')
  const drag = (target: Element, from: number, to: number) => {
    fireEvent.pointerDown(target, { clientX: 100, clientY: from })
    fireEvent.pointerMove(target, { clientX: 100, clientY: to })
    fireEvent.pointerUp(target, { clientX: 100, clientY: to })
  }
  return { onClose, sheet, drag }
}

test('arrastrar la hoja hacia abajo la cierra; un tirón corto la devuelve a su sitio', () => {
  const { onClose, sheet, drag } = setup()
  drag(screen.getByRole('heading', { name: 'Guardar' }), 300, 340)
  expect(onClose).not.toHaveBeenCalled()
  expect(sheet.style.transform).toBe('')
  drag(screen.getByRole('heading', { name: 'Guardar' }), 300, 420)
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('mientras se arrastra, la hoja sigue al dedo', () => {
  const { sheet } = setup()
  fireEvent.pointerDown(sheet, { clientX: 100, clientY: 300 })
  fireEvent.pointerMove(sheet, { clientX: 100, clientY: 350 })
  expect(sheet.style.transform).toContain('50px')
})

test('arrastrar hacia arriba o sobre un campo no hace nada', () => {
  const { onClose, sheet, drag } = setup()
  drag(sheet, 300, 100)
  drag(screen.getByLabelText('Nombre'), 300, 500)
  expect(onClose).not.toHaveBeenCalled()
})
