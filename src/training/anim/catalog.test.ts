import { readdirSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { animationFor, figureFor, hasSpecificAnimation } from './catalog.ts'
import { joints, poseAt } from './engine.ts'

/** Toda la biblioteca base: nombre, categoría y figura 3D que le toca */
const LIBRARY: [string, string, string][] = [
  ['Activación antes del máximo (PAP)', 'calentamiento', 'dominada_salto'], ['Calentamiento de dedos', 'calentamiento', 'asistida'], ['Calentamiento general', 'calentamiento', 'saltos'],
  ['Travesías de calentamiento progresivo', 'calentamiento', 'travesia'], ['Circuito de fuerza general', 'core', 'saltos'], ['Elevaciones de piernas colgado', 'core', 'piernas'],
  ['Feet forward (core en pared)', 'core', 'pie_alto'], ['Hollow body', 'core', 'hollow'], ['Plancha', 'core', 'plancha'], ['Rueda abdominal', 'core', 'rueda'],
  ['Levantamiento de bloque', 'dedos', 'bloque'], ['Repeticiones 7"/3"', 'dedos', 'intermitente'], ['Suspensión a una mano', 'dedos', 'una_mano'],
  ['Suspensión en barra o canto grande (iniciación)', 'dedos', 'suspension'], ['Suspensión en canto grande con lastre', 'dedos', 'suspension_lastre'],
  ['Suspensión en canto mínimo sin lastre', 'dedos', 'suspension'], ['Suspensión máxima 10"', 'dedos', 'suspension_lastre'], ['Suspensiones intermitentes', 'dedos', 'intermitente'],
  ['Test de suspensión en regleta de 14 mm', 'dedos', 'suspension'], ['Test máximo de dedos 20 mm', 'dedos', 'suspension_lastre'], ['Flexiones', 'empuje', 'flexion'],
  ['Fondos', 'empuje', 'fondos'], ['Fuerza-hipertrofia con margen', 'empuje', 'flexion'], ['Press banca', 'empuje', 'banca'], ['Press militar', 'empuje', 'press'],
  ['Rotación externa con goma', 'empuje', 'rotacion'], ['4×4 en bloques', 'escalada', 'escalada'], ['Bloque en regletas con margen', 'escalada', 'escalada'],
  ['Bloques al límite', 'escalada', 'escalada'], ['Bloques de fuerza (pasos largos o dinámicos)', 'escalada', 'paso_largo'], ['Campus board', 'escalada', 'campus_alterna'],
  ['Circuito de resistencia', 'escalada', 'travesia'], ['Entrenamiento con oclusión (BFR)', 'escalada', 'travesia'], ['Escalada continua de baja intensidad', 'escalada', 'travesia'],
  ['Escalada intermitente de baja intensidad', 'escalada', 'travesia'], ['Intervalos intensos con recuperación activa', 'escalada', 'travesia'],
  ['Potencia en campus controlando la velocidad', 'escalada', 'campus_salta'], ['Resistencia por intervalos largos', 'escalada', 'travesia'],
  ['Test de bloque máximo', 'escalada', 'escalada'], ['Estiramiento de antebrazos', 'movilidad', 'antebrazo'], ['Estiramiento de cadera (rana)', 'movilidad', 'rana'],
  ['Movilidad de hombros', 'movilidad', 'disloca'], ['Vuelta a la calma en travesía', 'movilidad', 'travesia'], ['Peso muerto', 'piernas', 'muerto'],
  ['Sentadilla', 'piernas', 'sentadilla_barra'], ['Sentadilla a una pierna', 'piernas', 'pistola'], ['Bloqueos', 'tiron', 'bloqueo'], ['Bloqueos hasta la fatiga', 'tiron', 'bloqueo'],
  ['Bloqueos máximos', 'tiron', 'bloqueo'], ['Dominadas con lastre', 'tiron', 'dominada_lastre'], ['Dominadas excéntricas', 'tiron', 'excentrica'],
  ['Front lever (progresión)', 'tiron', 'front_lever'], ['Remo con barra', 'tiron', 'remo_barra'], ['Test de dominadas seguidas', 'tiron', 'dominada'],
  ['Test máximo de dominada', 'tiron', 'dominada_lastre'], ['Tracción con cargas altas (iniciación a la fuerza máxima)', 'tiron', 'dominada_lastre'],
  ['Tracción con cargas máximas', 'tiron', 'dominada_lastre'], ['Suspensión con pies en el suelo', 'dedos', 'asistida'], ['Suspensión en mano abierta', 'dedos', 'mano_abierta'],
  ['Extensión de muñeca', 'dedos', 'muneca'], ['Retracciones escapulares colgado', 'tiron', 'escapular'], ['Dominadas', 'tiron', 'dominada'],
  ['Dominadas supinas', 'tiron', 'dominada_supina'], ['Dominadas explosivas', 'tiron', 'dominada_salto'], ['Front lever con rodillas al pecho', 'tiron', 'lever_rodillas'],
  ['Front lever a una pierna', 'tiron', 'lever_pierna'], ['Front lever con piernas abiertas', 'tiron', 'lever_abierta'], ['Remo con mancuernas', 'tiron', 'remo'],
  ['Remo a una mano con apoyo', 'tiron', 'remo_banco'], ['Remo con barra, agarre ancho', 'tiron', 'remo_ancho'], ['Remo sentado con polea', 'tiron', 'remo_polea'],
  ['Face pull con goma', 'tiron', 'face_pull'], ['Curl de bíceps', 'tiron', 'curl'], ['Campus: listón a listón', 'escalada', 'campus_junta'],
  ['Campus: escalera', 'escalada', 'campus_alterna'], ['Campus: saltando un listón', 'escalada', 'campus_salta'], ['Campus: máxima extensión', 'escalada', 'campus_max'],
  ['Campus: dobles', 'escalada', 'campus_doble'], ['Técnica de pies', 'escalada', 'tecnica_pies'], ['Pie alto', 'escalada', 'pie_alto'], ['Pasos largos', 'escalada', 'paso_largo'],
  ['Lanzamiento', 'escalada', 'dinamico'], ['Flexiones plus', 'empuje', 'flexion_plus'], ['Fondos plus', 'empuje', 'fondos_plus'], ['Fondos en silla', 'empuje', 'fondos_banco'],
  ['Press inclinado con mancuernas', 'empuje', 'press_inclinado'], ['Press militar con barra', 'empuje', 'press_barra'], ['Apertura de pectorales en máquina', 'empuje', 'pec_maquina'],
  ['Elevaciones laterales', 'empuje', 'lateral'], ['Rotación externa tumbada', 'empuje', 'rotacion_lado'], ['Plancha con brazos estirados', 'core', 'plancha_manos'],
  ['Plancha con rodillas apoyadas', 'core', 'plancha_rodillas'], ['Plancha a un pie', 'core', 'plancha_pie'], ['Plancha lateral', 'core', 'plancha_lateral'],
  ['Supermán a cuatro patas', 'core', 'superman'], ['Press Pallof', 'core', 'pallof'], ['Caídas con correas', 'core', 'trx'], ['Paseo del granjero', 'core', 'granjero'],
  ['Rodillas a los codos', 'core', 'rodillas_codos'], ['Pies a la barra', 'core', 'pies_barra'], ['Sentadilla sin peso', 'piernas', 'sentadilla'],
  ['Sentadilla a caja', 'piernas', 'sentadilla_caja'], ['Peso muerto rumano', 'piernas', 'rumano'], ['Balanceo con pesa rusa', 'piernas', 'balanceo'],
  ['Sentadilla búlgara', 'piernas', 'bulgara'], ['Zancadas', 'piernas', 'zancada'], ['Subidas al cajón con peso', 'piernas', 'subida'], ['Saltos al cajón', 'piernas', 'salto_cajon'],
  ['Elevaciones de talones', 'piernas', 'talones'], ['Gemelos en escalón', 'piernas', 'gemelos'], ['Sóleo sentado', 'piernas', 'soleo'], ['Extensión de rodilla', 'piernas', 'rodillas'],
  ['Curl nórdico', 'piernas', 'nordico'], ['Bisagra de rodillas', 'piernas', 'razor'], ['Puente de glúteo', 'piernas', 'puente'], ['Saltos de tijera', 'calentamiento', 'saltos'],
  ['Correr', 'calentamiento', 'correr'], ['Bici estática', 'calentamiento', 'bici'], ['Círculos de hombro', 'calentamiento', 'circulos'],
  ['Retracción escapular de pie', 'calentamiento', 'retraccion'], ['Aperturas con goma', 'calentamiento', 'apertura_banda'], ['Colgado pasivo', 'movilidad', 'pasivo'],
  ['Deslizamientos en pared', 'movilidad', 'deslizar'], ['Gato y vaca', 'movilidad', 'gato'], ['Rotación torácica', 'movilidad', 'toracica'],
  ['Zancada baja con rotación', 'movilidad', 'zancada_rot'], ['Enhebrar la aguja', 'movilidad', 'aguja'], ['Postura del niño', 'movilidad', 'nino'], ['Pichón', 'movilidad', 'pichon'],
  ['90/90', 'movilidad', 'noventa'], ['Sentadilla profunda', 'movilidad', 'profunda'], ['Círculos de cadera', 'movilidad', 'cadera'], ['Estiramiento de pecho', 'movilidad', 'pecho'],
  ['Estiramiento de espalda en silla', 'movilidad', 'dorsal_silla'], ['Estiramiento de tríceps', 'movilidad', 'triceps'], ['Estiramiento de cuello', 'movilidad', 'trapecio'],
  ['Estiramiento de isquios con goma', 'movilidad', 'isquios'], ['Estiramiento de gemelo', 'movilidad', 'gemelo_pared'], ['Movilidad de tobillo', 'movilidad', 'tobillo'],
  ['Rodillo en la espalda', 'movilidad', 'rodillo_espalda'], ['Rodillo en el gemelo', 'movilidad', 'rodillo_gemelo'],
]
describe('animaciones de ejercicios', () => {
  it('cada ejercicio de la biblioteca tiene su propia animación', () => {
    for (const [n] of LIBRARY) expect(hasSpecificAnimation(n), n).toBe(true)
  })
  it('cada ejercicio tiene la figura 3D que le toca', () => {
    expect(LIBRARY.map(([n, c]) => [n, figureFor(n, c)])).toEqual(LIBRARY.map(([n, , id]) => [n, id]))
  })
  it('cada figura tiene su miniatura, y entre todas no pasan de 600 KB', () => {
    const list = (dir: string) => readdirSync(`src/training/anim/figure/${dir}`)
    expect(list('mini').map((f) => f.replace('.webp', '')).sort()).toEqual(list('clips').map((f) => f.replace('.bin', '')).sort())
    expect(list('mini').reduce((n, f) => n + statSync(`src/training/anim/figure/mini/${f}`).size, 0)).toBeLessThan(600 * 1024)
  })
  it('un ejercicio propio parecido no coge la figura de otro', () => {
    const own = [['Flexiones explosivas', 'empuje', 'flexion'], ['Dominadas agarre ancho', 'tiron', 'dominada'], ['Estiramiento de pectorales', 'movilidad', 'gato']] as const
    for (const [n, c, id] of own) expect(figureFor(n, c), n).toBe(id)
  })
  it('todas las figuras existen y todas se usan', () => {
    const files = Object.keys(import.meta.glob('./figure/clips/*.bin')).map((f) => f.split('/').pop()!.replace('.bin', ''))
    expect([...new Set(LIBRARY.map(([, , id]) => id))].sort()).toEqual(files.sort())
    for (const c of ['dedos', 'tiron', 'empuje', 'core', 'piernas', 'escalada', 'movilidad', 'calentamiento', 'otra']) expect(files, c).toContain(figureFor('Inventado', c))
  })
  it('un ejercicio desconocido usa la animación de su categoría', () => {
    expect(animationFor('Ejercicio inventado', 'tiron').view).toBe('front')
    expect(animationFor('Otro', 'categoría rara').keys.length).toBeGreaterThan(1)
  })
  it('las posturas son válidas en todo el ciclo', () => {
    for (const [n, c] of LIBRARY) {
      const a = animationFor(n, c)
      expect(a.keys[0]![0]).toBe(0)
      expect(a.keys[a.keys.length - 1]![0]).toBe(1)
      for (let u = 0; u <= 1; u += 0.05) {
        const j = joints(poseAt(a.keys, u), a.view, a.arm, a.leg)
        for (const p of [j.head, j.eL, j.eR, j.kL, j.kR]) expect(p.every(Number.isFinite), `${n} ${u}`).toBe(true)
      }
    }
  })
})
