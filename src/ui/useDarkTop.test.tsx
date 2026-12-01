import { render } from '@testing-library/react'
import { useDarkTop } from './useDarkTop.ts'

function Page() {
  useDarkTop()
  return null
}

test('mientras se ve, la barra del navegador se pide negra; al salir vuelve como estaba', () => {
  document.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#f2f2f7" media="(prefers-color-scheme: light)">')
  const meta = document.querySelector('meta[name="theme-color"]')!
  const view = render(<Page />)
  expect(meta).toHaveAttribute('content', '#000000')
  view.unmount()
  expect(meta).toHaveAttribute('content', '#f2f2f7')
  meta.remove()
})
