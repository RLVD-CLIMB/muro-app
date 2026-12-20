import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Sheet } from './Sheet.tsx'

function Demo() {
  const [open, setOpen] = useState(false)
  return <><button onClick={() => setOpen(true)}>Abrir</button>{open && <Sheet title="Hoja" onClose={() => setOpen(false)}>x</Sheet>}</>
}

test('la hoja crece desde el botón que la abre', async () => {
  const animate = vi.fn()
  HTMLElement.prototype.animate = animate
  render(<Demo />)
  await userEvent.click(screen.getByRole('button', { name: 'Abrir' }))
  expect(animate.mock.calls[0]![0][0]).toMatchObject({ transform: 'scale(0.15)' })
  expect(screen.getByRole('dialog').style.animation).toBe('none')
  delete (HTMLElement.prototype as { animate?: unknown }).animate
})
