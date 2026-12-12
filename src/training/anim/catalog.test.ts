import { describe, expect, it } from 'vitest'
import { animationFor, hasSpecificAnimation } from './catalog.ts'
import { joints, poseAt } from './engine.ts'

const LIBRARY: [string, string][] = [
  ['Activación antes del máximo (PAP)', 'calentamiento'], ['Calentamiento de dedos', 'calentamiento'], ['Calentamiento general', 'calentamiento'], ['Cardio KAKO (caminar y correr)', 'calentamiento'],
  ['Círculos de hombro', 'calentamiento'], ['Gato-camello', 'calentamiento'], ['Puente de glúteo', 'calentamiento'], ['Travesías de calentamiento progresivo', 'calentamiento'],
  ['Elevaciones de piernas colgado', 'core'], ['Hollow body', 'core'], ['Plancha', 'core'], ['Rueda abdominal', 'core'],
  ['Levantamiento de bloque', 'dedos'], ['Repeticiones 7"/3"', 'dedos'], ['Suspensión a una mano', 'dedos'], ['Suspensión en canto grande con lastre', 'dedos'], ['Suspensión máxima 10"', 'dedos'], ['Suspensiones intermitentes', 'dedos'], ['Test máximo de dedos 20 mm', 'dedos'],
  ['Flexiones', 'empuje'], ['Fondos', 'empuje'], ['Press banca', 'empuje'], ['Press militar', 'empuje'], ['Rotación externa con goma', 'empuje'],
  ['4×4 en bloques', 'escalada'], ['Bloques al límite', 'escalada'], ['Campus board', 'escalada'], ['Escalada continua de baja intensidad', 'escalada'], ['Técnica de pies (silencio y precisión)', 'escalada'], ['Test de bloque máximo', 'escalada'],
  ['90/90 (transiciones)', 'movilidad'], ['Estiramiento de antebrazos', 'movilidad'], ['Pass-through con banda', 'movilidad'], ['Pichón / figura 4', 'movilidad'], ['Postura de la rana (frog)', 'movilidad'], ['Wall slides', 'movilidad'],
  ['Peso muerto', 'piernas'], ['Sentadilla', 'piernas'], ['Sentadilla a una pierna', 'piernas'], ['Saltos a caja baja (pliometría suave)', 'piernas'],
  ['Bloqueos', 'tiron'], ['Dominadas con lastre', 'tiron'], ['Dominadas excéntricas', 'tiron'], ['Front lever (progresión)', 'tiron'], ['Remo con barra', 'tiron'], ['Test de dominadas seguidas', 'tiron'], ['Tracción con cargas máximas', 'tiron'],
]
describe('animaciones de ejercicios', () => {
  it('cada ejercicio de la biblioteca tiene su propia animación', () => {
    for (const [n] of LIBRARY) expect(hasSpecificAnimation(n), n).toBe(true)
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
