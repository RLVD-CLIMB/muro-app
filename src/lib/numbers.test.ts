import type { SessionExercise } from '../data/training.ts'
import { bump, clock, fieldsFor, FIELDS, startNumbers, tap, tidy } from './numbers.ts'

const vacio: SessionExercise = { id: 'e', session_id: 's', position: 0, exercise_id: 'x', section: 'principal', sets: null, reps: null, work_s: null, rest_s: null, set_rest_s: null,
  load_kg: null, load_pct: null, test_exercise_id: null, rpe_target: null, grade_min: null, grade_max: null, problem_ids: [], notes: '' }
const press = { measure: 'kg', category: 'empuje' }, suspension = { measure: 'kg', category: 'dedos' }, plancha = { measure: 'segundos', category: 'core' }
const goma = { measure: 'reps', category: 'empuje' }, cuatro = { measure: 'grado', category: 'escalada' }, libre = { measure: 'libre', category: 'calentamiento' }

test('cada ejercicio enseña solo los números que necesita', () => {
  expect(fieldsFor(press, vacio).main).toEqual(['sets', 'reps', 'load', 'set_rest_s'])
  expect(fieldsFor(suspension, vacio).main).toEqual(['sets', 'work_s', 'load', 'set_rest_s'])
  expect(fieldsFor(plancha, vacio).main).toEqual(['sets', 'work_s', 'set_rest_s'])
  expect(fieldsFor(goma, vacio).main).toEqual(['sets', 'reps', 'set_rest_s'])
  expect(fieldsFor(cuatro, vacio).main).toEqual(['grade_min', 'grade_max', 'sets', 'reps', 'set_rest_s', 'problem_ids'])
  expect(fieldsFor(libre, vacio).main).toEqual(['notes'])
})

test('lo que ya tiene un número guardado se ve siempre', () => {
  expect(fieldsFor(press, { ...vacio, work_s: 20 }).main).toEqual(['sets', 'work_s', 'load', 'set_rest_s'])
  expect(fieldsFor(press, { ...vacio, reps: 5, work_s: 20, rest_s: 5 }).main).toEqual(['sets', 'reps', 'work_s', 'rest_s', 'load', 'set_rest_s'])
  expect(fieldsFor(suspension, { ...vacio, reps: 5 }).main).toEqual(['sets', 'reps', 'load', 'set_rest_s'])
  expect(fieldsFor(libre, { ...vacio, sets: 4 }).main).toEqual(['notes', 'sets'])
  expect(fieldsFor(plancha, { ...vacio, load_pct: 80 }).main).toContain('load')
})

test('nada de lo que se podía escribir se pierde: lo que no está a la vista, en «Más opciones»', () => {
  for (const x of [press, suspension, plancha, goma, cuatro, libre]) {
    const { main, more } = fieldsFor(x, vacio)
    // El grado y los bloques del muro solo tienen sentido escalando
    const all = FIELDS.filter((f) => x === cuatro || !['grade_min', 'grade_max', 'problem_ids'].includes(f))
    expect([...main, ...more].sort()).toEqual([...all].sort())
  }
})

test('los números de partida: los de la última vez o los normales de su medida', () => {
  expect(startNumbers(press)).toEqual({ sets: 3, reps: 8, set_rest_s: 120 })
  expect(startNumbers(suspension)).toEqual({ sets: 3, work_s: 10, set_rest_s: 180 })
  expect(startNumbers(cuatro)).toEqual({ sets: 4, reps: 4, set_rest_s: 240 })
  expect(startNumbers(libre)).toEqual({})
  const last = { ...vacio, sets: 5, reps: 5, load_kg: 40, load_step: 2.5, notes: 'Despacio', problem_ids: ['w'] }
  expect(startNumbers(press, last)).toMatchObject({ sets: 5, reps: 5, load_kg: 40, load_step: 2.5, set_rest_s: null })
  expect(startNumbers(press, last)).not.toHaveProperty('notes')
  expect(startNumbers(press, last)).not.toHaveProperty('id')
})

test('cada toque sube o baja lo razonable', () => {
  expect(bump('set_rest_s', 105, 1, 'empuje')).toBe(120)
  expect(bump('set_rest_s', 120, 1, 'empuje')).toBe(150)
  expect(bump('set_rest_s', 150, -1, 'empuje')).toBe(120)
  expect(bump('set_rest_s', 120, -1, 'empuje')).toBe(105)
  expect(bump('work_s', 30, 1, 'core')).toBe(35)
  expect(bump('work_s', 10, 1, 'dedos')).toBe(11)
  expect(bump('work_s', 300, 1, 'calentamiento')).toBe(360)
  expect(bump('load', null, 1, 'empuje')).toBe(2.5)
  expect(bump('load', 10, 1, 'dedos')).toBe(11)
  expect(bump('load', 0, -1, 'tiron')).toBe(-2.5)
  expect(bump('load', 500, 1, 'empuje')).toBe(500)
  expect(bump('sets', 1, -1, 'empuje')).toBe(1)
})
test('por debajo de su mínimo, lo que es opcional se queda sin decir', () => {
  expect(bump('sets_max', 1, -1, 'empuje')).toBeNull()
  expect(bump('rpe_target', 1, -1, 'empuje')).toBeNull()
  expect(bump('grade_min', 0, -1, 'escalada')).toBeNull()
  expect(bump('rpe_target', null, 1, 'empuje')).toBe(7)
})

test('un tope nunca queda por debajo de su mínimo, y sin peso no hay subida', () => {
  expect(tidy({ ...vacio, sets: 6, sets_max: 5 }).sets_max).toBe(6)
  expect(tidy({ ...vacio, sets_max: 5 }).sets_max).toBeNull()
  expect(tidy({ ...vacio, reps: 8, reps_max: 6 }).reps_max).toBe(8)
  expect(tidy({ ...vacio, reps: 8, work_s: 10, ce_max: 9 }).ce_max).toBe(10) // si hay segundos, se cuentan segundos
  expect(tidy({ ...vacio, ce_max: 9 }).ce_max).toBeNull()
  expect(tidy({ ...vacio, load_step: 2.5 }).load_step).toBeNull()
  expect(tidy({ ...vacio, load_kg: 0 }).load_kg).toBeNull()
  expect(tidy({ ...vacio, load_kg: 0, load_step: 2.5 })).toMatchObject({ load_kg: 0, load_step: 2.5 })
  expect(tidy({ ...vacio, load_kg: 40, load_step: 0 }).load_step).toBeNull()
  expect(tidy({ ...vacio, grade_min: 8, grade_max: 6 })).toMatchObject({ grade_min: 8, grade_max: 8 })
  expect(tidy({ ...vacio, load_pct: 80, test_exercise_id: null }).load_pct).toBeNull() // la base no deja un % sin test
})

test('el tiempo se lee en segundos y minutos', () => {
  expect([10, 60, 90, 120, 3600].map(clock)).toEqual(['10 s', '1 min', '1 min 30 s', '2 min', '60 min'])
})

test('un toque respeta los topes: subir las series se los lleva y bajar el tope del todo lo quita', () => {
  expect(tap({ ...vacio, sets: 5, sets_max: 5 }, 'sets', 1, 'empuje')).toMatchObject({ sets: 6, sets_max: 6 })
  expect(tap({ ...vacio, sets: 3 }, 'sets_max', 1, 'empuje').sets_max).toBe(5)
  expect(tap({ ...vacio, sets: 6 }, 'sets_max', 1, 'empuje').sets_max).toBe(7)
  expect(tap({ ...vacio, sets: 3, sets_max: 4 }, 'sets_max', -1, 'empuje').sets_max).toBeNull()
  expect(tap({ ...vacio, load_kg: 40, load_step: 2.5 }, 'load', 1, 'empuje')).toMatchObject({ load_kg: 42.5, load_step: 2.5 })
  expect(tap({ ...vacio, load_pct: 80, test_exercise_id: 't' }, 'load', 1, 'dedos')).toMatchObject({ load_pct: 85, load_kg: null })
})
