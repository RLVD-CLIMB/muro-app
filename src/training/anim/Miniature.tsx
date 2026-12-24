import { figureFor } from './catalog.ts'

const FILES = import.meta.glob<string>('./figure/mini/*.webp', { query: '?url&no-inline', import: 'default', eager: true })
/** La foto de una figura, hecha con scripts/miniaturas.mjs. */
export const miniature = (id: string) => FILES[`./figure/mini/${id}.webp`]

/** El ejercicio en pequeño, para las listas. */
export const Miniature = ({ name = '', category = '' }: { name?: string; category?: string }) => (
  <span className="ex-thumb fig" aria-hidden="true"><img src={miniature(figureFor(name, category))} alt="" loading="lazy" /></span>
)
