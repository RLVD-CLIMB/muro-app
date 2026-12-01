import { useEffect } from 'react'

/** Para pantallas con el muro negro arriba: que el navegador del móvil no tiña esa zona de claro. */
export function useDarkTop() {
  useEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')]
    const before = metas.map((m) => m.content)
    metas.forEach((m) => { m.content = '#000000' })
    return () => metas.forEach((m, i) => { m.content = before[i]! })
  }, [])
}
