import { fireEvent } from '@testing-library/react'

/** Lo que manda un móvil tras `pointerup`: `touchend` y, si nadie lo anula, un ratón de imitación que corta las animaciones del visor */
export function liftFinger(el: Element) {
  if (!fireEvent.touchEnd(el)) return
  fireEvent.mouseDown(el)
  fireEvent.mouseUp(el)
}
