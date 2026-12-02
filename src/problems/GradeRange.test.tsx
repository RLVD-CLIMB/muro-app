import { fireEvent, render, screen } from '@testing-library/react'
import { GradeRange } from './GradeRange.tsx'

const setup = (min?: number, max?: number) => {
  const onChange = vi.fn()
  render(<GradeRange min={min} max={max} onChange={onChange} />)
  return onChange
}

test('sin filtro enseña todo el rango y los dos extremos son los de la escala', () => {
  setup()
  expect(screen.getByRole('slider', { name: 'Grado mínimo' })).toHaveValue('0')
  expect(screen.getByRole('slider', { name: 'Grado máximo' })).toHaveValue('21')
  expect(screen.getByText('4')).toBeInTheDocument()
  expect(screen.getByText('8C+')).toBeInTheDocument()
})

test('mover una punta filtra; dejarla en el extremo quita ese límite', () => {
  const onChange = setup(undefined, undefined)
  fireEvent.change(screen.getByRole('slider', { name: 'Grado mínimo' }), { target: { value: '4' } })
  expect(onChange).toHaveBeenLastCalledWith({ gradeMin: 4, gradeMax: undefined })
  fireEvent.change(screen.getByRole('slider', { name: 'Grado máximo' }), { target: { value: '10' } })
  expect(onChange).toHaveBeenLastCalledWith({ gradeMin: undefined, gradeMax: 10 })
})

test('las puntas no se cruzan', () => {
  const onChange = setup(6, 8)
  expect(screen.getByText('6B')).toBeInTheDocument()
  expect(screen.getByText('6C')).toBeInTheDocument()
  fireEvent.change(screen.getByRole('slider', { name: 'Grado mínimo' }), { target: { value: '12' } })
  expect(onChange).toHaveBeenLastCalledWith({ gradeMin: 8, gradeMax: 8 })
  fireEvent.change(screen.getByRole('slider', { name: 'Grado máximo' }), { target: { value: '2' } })
  expect(onChange).toHaveBeenLastCalledWith({ gradeMin: 6, gradeMax: 6 })
})

test('un mínimo mayor que el máximo (de una dirección rara) no deja las puntas cruzadas', () => {
  setup(15, 3)
  expect(screen.getByRole('slider', { name: 'Grado mínimo' })).toHaveValue('3')
  expect(screen.getByRole('slider', { name: 'Grado máximo' })).toHaveValue('3')
})
