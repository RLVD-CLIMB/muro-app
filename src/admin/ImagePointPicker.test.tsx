import { fireEvent, render } from '@testing-library/react'
import { ImagePointPicker } from './ImagePointPicker.tsx'

function setup(props: Partial<React.ComponentProps<typeof ImagePointPicker>> = {}) {
  const onAddPoint = vi.fn()
  const utils = render(
    <ImagePointPicker imageUrl="blob:foto" width={1000} height={500} points={[]} onAddPoint={onAddPoint} {...props} />,
  )
  const svg = utils.container.querySelector('svg')!
  // Dibujado a 0.5 px por px de imagen: 500×250 en pantalla
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 500, height: 250, right: 500, bottom: 250, x: 0, y: 0, toJSON: () => ({}) })
  const tap = (x: number, y: number, x2 = x) => {
    fireEvent.pointerDown(svg, { clientX: x, clientY: y })
    fireEvent.pointerUp(svg, { clientX: x2, clientY: y })
  }
  return { ...utils, svg, onAddPoint, tap }
}

describe('ImagePointPicker', () => {
  test('un toque añade un punto en px de la imagen', () => {
    const { tap, onAddPoint } = setup()
    tap(100, 50)
    expect(onAddPoint).toHaveBeenCalledWith({ x: 200, y: 100 })
  })

  test('arrastrar (mover la imagen) no añade punto', () => {
    const { tap, onAddPoint } = setup()
    tap(100, 50, 160)
    expect(onAddPoint).not.toHaveBeenCalled()
  })

  test('con el máximo de puntos, no añade más', () => {
    const pts = [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }, { x: 4, y: 4 }]
    const { tap, onAddPoint } = setup({ points: pts, maxPoints: 4 })
    tap(100, 50)
    expect(onAddPoint).not.toHaveBeenCalled()
  })

  test('no añade puntos fuera de la imagen', () => {
    const { tap, onAddPoint } = setup()
    tap(100, 300)
    expect(onAddPoint).not.toHaveBeenCalled()
  })

  test('numera los puntos y los une; cerrado si es un contorno', () => {
    const pts = [{ x: 10, y: 10 }, { x: 900, y: 10 }, { x: 900, y: 400 }]
    const { container } = setup({ points: pts, closed: true })
    expect(container.querySelectorAll('[data-point]')).toHaveLength(3)
    expect(container.querySelector('[data-point="1"] text')!.textContent).toBe('1')
    expect(container.querySelector('polygon')).not.toBeNull()
  })
})
