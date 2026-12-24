import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { PhotoZoom } from './PhotoZoom.tsx'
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

test('al soltar vuelve o se va deslizándose, y solo entonces se cierra', () => {
  const running: { onfinish: (() => void) | null }[] = []
  const animate = vi.fn((_frames: Keyframe[]) => { const a = { onfinish: null as (() => void) | null, cancel: () => {} }; running.push(a); return a })
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value: animate })
  const { onClose, drag } = setup()
  drag(screen.getByRole('heading', { name: 'Guardar' }), 300, 330)
  expect(animate).toHaveBeenCalledTimes(1)
  expect(onClose).not.toHaveBeenCalled()
  drag(screen.getByRole('heading', { name: 'Guardar' }), 300, 460)
  expect(animate).toHaveBeenCalledTimes(2)
  expect(onClose).not.toHaveBeenCalled()
  running[1]!.onfinish!()
  expect(onClose).toHaveBeenCalledTimes(1)
  delete (Element.prototype as unknown as { animate?: unknown }).animate
})

test('mientras se arrastra, el navegador no desplaza nada por su cuenta', () => {
  const { sheet } = setup()
  fireEvent.pointerDown(sheet, { clientX: 100, clientY: 300 })
  fireEvent.pointerMove(sheet, { clientX: 100, clientY: 340 })
  expect(fireEvent.touchMove(sheet, { touches: [{ clientX: 100, clientY: 340 }] })).toBe(false) // preventDefault
  fireEvent.pointerUp(sheet, { clientX: 100, clientY: 340 })
  expect(fireEvent.touchMove(sheet, { touches: [{ clientX: 100, clientY: 340 }] })).toBe(true)
})

test('un gesto de lado no mueve la hoja (gira la figura 3D) y hacia arriba se puede desplazar', () => {
  const { onClose, sheet } = setup()
  fireEvent.pointerDown(sheet, { clientX: 100, clientY: 300 })
  fireEvent.pointerMove(sheet, { clientX: 130, clientY: 305 })
  fireEvent.pointerMove(sheet, { clientX: 200, clientY: 450 })
  expect(sheet.style.transform).toBe('')
  fireEvent.pointerUp(sheet, { clientX: 200, clientY: 450 })
  expect(onClose).not.toHaveBeenCalled()
  fireEvent.pointerDown(sheet, { clientX: 100, clientY: 300 })
  const up = () => fireEvent.touchMove(sheet, { touches: [{ clientX: 100, clientY: 280 }] })
  expect(up()).toBe(false) // todo cabe: Safari no debe rebotar
  Object.defineProperty(sheet, 'scrollHeight', { value: 900 })
  expect(up()).toBe(true)
})

describe('dónde está quien usa lector de pantalla o teclado', () => {
  function Demo({ field, zoom }: { field?: boolean; zoom?: boolean }) {
    const [open, setOpen] = useState<'menu' | 'otra' | null>(null)
    return (
      <>
        <button onClick={() => setOpen('menu')}>Abrir</button>
        {open === 'menu' && !zoom && (
          <Sheet title="Menú" onClose={() => setOpen(null)}>{field && <input aria-label="Nombre" autoFocus />}<button onClick={() => setOpen('otra')}>Seguir</button></Sheet>
        )}
        {open === 'menu' && zoom && <PhotoZoom src="x" label="Foto 1" onClose={() => setOpen(null)} />}
        {open === 'otra' && <Sheet title="Otra" onClose={() => setOpen(null)}>x</Sheet>}
      </>
    )
  }
  const opener = () => screen.getByRole('button', { name: 'Abrir' })

  test('al abrir pasa al título, y al cerrar vuelve al botón', async () => {
    const user = userEvent.setup()
    render(<Demo />)
    await user.click(opener())
    expect(screen.getByRole('heading', { name: 'Menú' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(opener()).toHaveFocus()
  })

  test('de una hoja a otra, al final vuelve al botón del principio', async () => {
    const user = userEvent.setup()
    render(<Demo />)
    await user.click(opener())
    await user.click(screen.getByRole('button', { name: 'Seguir' }))
    expect(screen.getByRole('heading', { name: 'Otra' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(opener()).toHaveFocus()
  })

  test('Safari no da el foco al botón que se toca: vuelve a él igualmente', () => {
    render(<Demo />)
    fireEvent.click(opener()) // sin foco, como en Safari
    expect(screen.getByRole('heading', { name: 'Menú' })).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(opener()).toHaveFocus()
  })

  test('si la hoja ya pone el cursor en un campo, se queda ahí', async () => {
    const user = userEvent.setup()
    render(<Demo field />)
    await user.click(opener())
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(opener()).toHaveFocus()
  })

  test('la foto ampliada también lo devuelve', async () => {
    const user = userEvent.setup()
    render(<Demo zoom />)
    await user.click(opener())
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(opener()).toHaveFocus()
  })
})
