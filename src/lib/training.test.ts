import { describe, expect, it, test } from 'vitest'
import { nextColor, PHASE_COLORS, placeAt, sessionLine, topExercises, inWeek, exercisesOf, sessionSummary, phaseOf, type BlockGoal, addDays, ceText, effortText, unreadMessages, hueOf, kindLabel, orderWarnings, compliance, fingersBackToBack, wallProblemsFor, latestMark, loadFromTest, monthGrid, mondayOf, planDays, planEnd, prescriptionText, progressSeries, sortBySection, levelWarnings, timerSteps, videoSource, videoThumb, type PlanBlock, type PlanSession } from './training.ts'

const block = (id: string, position: number, weeks: number, custom_weeks: number[] = []): PlanBlock =>
  ({ id, position, name: id, goal: 'fuerza', weeks, custom_weeks })
const session = (id: string, block_id: string, weekday: number, week: number | null = null): PlanSession =>
  ({ id, block_id, week, weekday, position: 0, kind: 'dedos', title: id })

describe('fechas', () => {
  it('lunes de la semana y sumar días', () => {
    expect(mondayOf('2027-01-07')).toBe('2027-01-04') // jueves → lunes
    expect(mondayOf('2027-01-10')).toBe('2027-01-04') // domingo → lunes anterior
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01')
  })

  it('el mes en semanas de lunes a domingo', () => {
    const g = monthGrid('2027-02')
    expect(g[0]![0]).toBe('2027-02-01')
    expect(g.at(-1)![6]).toBe('2027-02-28')
    expect(g.every((w) => w.length === 7)).toBe(true)
  })
})

describe('planDays', () => {
  const plan = { start_date: '2027-01-06' } // miércoles: la semana 1 empieza el lunes 4

  it('repite la semana tipo y encadena los bloques de entrenamiento', () => {
    const blocks = [block('fuerza', 0, 2), block('potencia', 1, 1)]
    const sessions = [session('L', 'fuerza', 0), session('V', 'fuerza', 4), session('X', 'potencia', 2)]
    const days = planDays(plan, blocks, sessions, [])
    expect(days.map((d) => `${d.date} ${d.session.id} s${d.planWeek}/${d.blockWeek}`)).toEqual([
      '2027-01-04 L s1/1', '2027-01-08 V s1/1',
      '2027-01-11 L s2/2', '2027-01-15 V s2/2',
      '2027-01-20 X s3/1',
    ])
    expect(planEnd(plan, blocks)).toBe('2027-01-24')
  })

  it('una semana retocada usa solo sus sesiones; si no tiene, es de descanso', () => {
    const blocks = [block('fuerza', 0, 3, [2, 3])]
    const sessions = [session('tipo', 'fuerza', 0), session('carga', 'fuerza', 1, 2)]
    const days = planDays(plan, blocks, sessions, [])
    expect(days.map((d) => `${d.planWeek} ${d.session.id}`)).toEqual(['1 tipo', '2 carga'])
  })

  it('aplica lo apuntado: sesión movida y hecha', () => {
    const days = planDays(plan, [block('fuerza', 0, 1)], [session('L', 'fuerza', 0)],
      [{ plan_session_id: 'L', week: 1, date: '2027-01-05', done: true }])
    expect(days[0]).toMatchObject({ date: '2027-01-05', scheduledDate: '2027-01-04', moved: true, done: true })
  })
})

describe('prescripción y vídeo', () => {
  it('resume la prescripción en una línea', () => {
    expect(prescriptionText({ sets: 5, reps: null, work_s: 10, rest_s: null, set_rest_s: 180, load_kg: null, load_pct: 85,
      rpe_target: null, grade_min: null, grade_max: null })).toBe('5 series · 10″ · 85 % del test · descanso 3′')
    expect(prescriptionText({ sets: 4, reps: 6, work_s: null, rest_s: null, set_rest_s: 90, load_kg: 20, load_pct: null,
      rpe_target: 8, grade_min: null, grade_max: null })).toBe('4 × 6 · 20 kg · RPE 8 · descanso 1′30″')
    expect(prescriptionText({ sets: 4, reps: 4, work_s: null, rest_s: null, set_rest_s: null, load_kg: -10, load_pct: null,
      rpe_target: null, grade_min: 6, grade_max: 7 })).toBe('4 × 4 · −10 kg · 6B–6B+')
  })

  it('miniatura de YouTube; el resto se queda sin miniatura', () => {
    expect(videoThumb('https://www.youtube.com/watch?v=abcDEF12345')).toBe('https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg')
    expect(videoThumb('https://youtu.be/abcDEF12345?t=3')).toBe('https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg')
    expect(videoThumb('https://www.youtube.com/shorts/abcDEF12345')).toBe('https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg')
    expect(videoThumb('https://vimeo.com/123')).toBeNull()
    expect(videoSource('https://www.instagram.com/reel/x')).toBe('Instagram')
  })
})

describe('sesión', () => {
  const none = { sets: null, reps: null, work_s: null, rest_s: null, set_rest_s: null }

  it('pasos del temporizador: repeticiones 7″/3″ en series', () => {
    const steps = timerSteps({ ...none, sets: 2, reps: 2, work_s: 7, rest_s: 3, set_rest_s: 120 })
    expect(steps.map((s) => `${s.kind}${s.seconds ?? ''} s${s.set}r${s.rep}`)).toEqual([
      'work7 s1r1', 'rest3 s1r1', 'work7 s1r2', 'setRest120 s1r2',
      'work7 s2r1', 'rest3 s2r1', 'work7 s2r2',
    ])
  })

  it('hay también descanso tras la última serie, antes del siguiente ejercicio', () => {
    const p = { ...none, sets: 2, reps: 1, work_s: 10, set_rest_s: 60 }
    expect(timerSteps(p).map((s) => s.kind)).toEqual(['work', 'setRest', 'work'])
    expect(timerSteps(p, true).map((s) => `${s.kind}${s.seconds ?? ''}`)).toEqual(['work10', 'setRest60', 'work10', 'rest60'])
    expect(timerSteps({ ...p, sets_max: 4 }, true).at(-1)!.kind).toBe('rest')
  })

  it('sin tiempo de trabajo, cada serie se marca a mano', () => {
    expect(timerSteps({ ...none, sets: 2, reps: 6, set_rest_s: 90 }).map((s) => `${s.kind}${s.seconds ?? ''}`))
      .toEqual(['manual', 'setRest90', 'manual'])
    expect(timerSteps(none)).toEqual([])
  })

  it('la carga en % sale de la última marca del test', () => {
    const logs = [{ exercise_id: 't', date: '2027-01-01', value: 20 }, { exercise_id: 't', date: '2027-02-01', value: 24 }, { exercise_id: 'x', date: '2027-03-01', value: 99 }]
    expect(latestMark(logs, 't')).toEqual({ date: '2027-02-01', value: 24 })
    expect(loadFromTest(85, 24)).toBe(20.5) // 20,4 → al medio kilo
    expect(latestMark(logs, 'nada')).toBeNull()
  })

  it('progreso: la mejor marca de cada día, en orden', () => {
    const logs = [
      { exercise_id: 'x', date: '2027-01-02', value: 10 }, { exercise_id: 'x', date: '2027-01-01', value: 8 },
      { exercise_id: 'x', date: '2027-01-02', value: 12 }, { exercise_id: 'x', date: '2027-01-03', value: null },
    ]
    expect(progressSeries(logs, 'x')).toEqual([{ date: '2027-01-01', value: 8 }, { date: '2027-01-02', value: 12 }])
  })

  it('avisa de dos días seguidos de dedos', () => {
    const day = (date: string, kind: string) => ({ date, session: { kind } })
    expect(fingersBackToBack([day('2027-01-04', 'dedos'), day('2027-01-05', 'maximos'), day('2027-01-07', 'dedos'), day('2027-01-08', 'gimnasio')]))
      .toEqual(['2027-01-05'])
  })
})

describe('seguimiento', () => {
  const day = (date: string, done: boolean, rpe: number | null = null) => ({ date, done, rpe })
  it('cuenta lo que tocaba hasta hoy en las últimas 4 semanas, y el esfuerzo medio', () => {
    const days = [day('2026-10-01', false), day('2026-11-10', true), day('2026-11-20', false), day('2026-12-01', true), day('2026-12-09', false)]
    const logs = [{ date: '2026-11-10', done: true, rpe: 6 }, { date: '2026-12-01', done: true, rpe: 9 }, { date: '2026-10-01', done: true, rpe: 2 }]
    expect(compliance(days, logs, '2026-12-04')).toEqual({ due: 3, done: 2, rpe: 7.5 })
    expect(compliance([], [], '2026-12-04')).toEqual({ due: 0, done: 0, rpe: null })
  })
})

describe('el peso de cada semana', () => {
  const base = { sets: null, reps: null, work_s: null, rest_s: null, set_rest_s: null, load_kg: null, load_pct: null,
    rpe_target: null, grade_min: null, grade_max: null }
  it('sube lo indicado por cada semana de la fase, en kilos o en % del test', () => {
    expect(inWeek({ ...base, load_kg: 40, load_step: 2.5 }, 1).load_kg).toBe(40)
    expect(inWeek({ ...base, load_kg: 40, load_step: 2.5 }, 3)).toMatchObject({ load_kg: 45, load_step: null })
    expect(inWeek({ ...base, load_pct: 80, load_step: 5 }, 4).load_pct).toBe(95)
    expect(inWeek({ ...base, load_kg: 40 }, 3).load_kg).toBe(40)
    expect(inWeek({ ...base, load_step: 2.5 }, 3)).toMatchObject({ load_kg: null, load_pct: null })
  })
  it('no se sale de los topes y la ayuda baja hasta cero', () => {
    expect(inWeek({ ...base, load_pct: 195, load_step: 5 }, 4).load_pct).toBe(200)
    expect(inWeek({ ...base, load_kg: 499, load_step: 2.5 }, 4).load_kg).toBe(500)
    expect(inWeek({ ...base, load_kg: -5, load_step: 2.5 }, 3).load_kg).toBe(0)
  })
  it('se escribe con coma y sin «+»', () => {
    expect(prescriptionText({ ...base, sets: 3, reps: 8, load_kg: 42.5 })).toBe('3 × 8 · 42,5 kg')
    expect(prescriptionText({ ...base, sets: 3, load_pct: 82.5 })).toBe('3 series · 82,5 % del test')
  })
  it('los ejercicios de un día: los suyos, en orden y con el peso de su semana', () => {
    const [, second] = planDays({ start_date: '2027-01-04' }, [block('fuerza', 0, 2)], [session('L', 'fuerza', 0)], [])
    const row = { ...base, session_id: 'L', section: 'principal' }
    const list = [{ ...row, id: 'b', position: 1, load_kg: 40, load_step: 2.5 }, { ...row, id: 'a', position: 0 }, { ...row, id: 'z', position: 0, session_id: 'otra' }]
    expect(exercisesOf(list, second!).map((e) => [e.id, e.load_kg])).toEqual([['a', null], ['b', 42.5]])
  })
})

it('los ejercicios más usados, de más a menos', () => {
  expect(topExercises(['a', 'b', 'b', 'c', 'c', 'c'], 2)).toEqual(['c', 'b'])
  expect(topExercises([])).toEqual([])
})

describe('cambiar un ejercicio de sitio', () => {
  const e = (id: string, position: number, section = 'principal') => ({ id, position, section })
  it('del tercero al primero cambia tres posiciones; al mismo sitio, ninguna', () => {
    const list = [e('a', 0), e('b', 1), e('c', 2), e('d', 3)]
    expect(placeAt(list, 2, 0)).toEqual([e('c', 0), e('a', 1), e('b', 2)])
    expect(placeAt(list, 1, 1)).toEqual([])
    expect(placeAt(list, 3, 4)).toEqual([]) // no hay más abajo
  })
  it('al soltarlo en otra parte de la sesión, toma esa parte', () => {
    expect(placeAt([e('a', 0, 'calentamiento'), e('b', 1), e('c', 2)], 2, 0)).toEqual([e('c', 0, 'calentamiento'), e('a', 1, 'calentamiento'), e('b', 2)])
    expect(placeAt([e('a', 0, 'calentamiento'), e('b', 0)], 0, 1)).toEqual([e('a', 1)]) // posiciones repetidas entre partes
  })
})

it('una sesión en una línea', () => {
  expect(sessionLine([])).toBe('Sin ejercicios')
  expect(sessionLine([{ sets: 3, reps: 8, work_s: null, rest_s: null, set_rest_s: 120 }])).toMatch(/^1 ejercicio · \d+ min$/)
})

describe('muro', () => {
  it('la prescripción dice cuántos bloques se eligieron', () => {
    expect(prescriptionText({ sets: 4, reps: 4, work_s: null, rest_s: null, set_rest_s: null, load_kg: null, load_pct: null,
      rpe_target: null, grade_min: null, grade_max: null, problem_ids: ['a', 'b'] })).toBe('4 × 4 · 2 bloques elegidos')
  })
  const wall = [{ id: 'a', name: 'Arista', grade: 6 }, { id: 'b', name: 'Bola', grade: 8 }, { id: 'c', name: 'Canto', grade: 5 }, { id: 'd', name: 'Duna', grade: 9 }]
  it('los bloques elegidos, en su orden; si no hay, los del rango de grado, de fácil a difícil', () => {
    expect(wallProblemsFor(wall, { grade_min: null, grade_max: null, problem_ids: ['d', 'zz', 'a'] }).map((p) => p.id)).toEqual(['d', 'a'])
    expect(wallProblemsFor(wall, { grade_min: 6, grade_max: 8, problem_ids: [] }).map((p) => p.id)).toEqual(['a', 'b'])
    expect(wallProblemsFor(wall, { grade_min: 8, grade_max: null, problem_ids: [] }).map((p) => p.id)).toEqual(['b', 'd'])
    expect(wallProblemsFor(wall, { grade_min: null, grade_max: null, problem_ids: [] })).toEqual([])
  })
})

describe('prescripción del libro: rangos, carácter de esfuerzo y secciones', () => {
  const base = { sets: null, reps: null, work_s: null, rest_s: null, set_rest_s: null, load_kg: null, load_pct: null,
    rpe_target: null, grade_min: null, grade_max: null }
  it('rangos de series y repeticiones', () => {
    expect(prescriptionText({ ...base, sets: 3, sets_max: 5, reps: 4, reps_max: 5 })).toBe('3–5 × 4–5')
    expect(prescriptionText({ ...base, sets: 3, sets_max: 4 })).toBe('3–4 series')
  })
  it('el carácter de esfuerzo se escribe «hechas(posibles)», en segundos si hay tiempo', () => {
    expect(prescriptionText({ ...base, sets: 4, reps: 10, ce_max: 14 })).toBe('4 × 10 · CE 10(14)')
    expect(prescriptionText({ ...base, sets: 3, work_s: 10, ce_max: 13 })).toBe('3 series · 10″ · CE 10″(13″)')
  })
  it('ordena por sección y luego por posición', () => {
    const list = [
      { id: 'a', section: 'compensatorio', position: 0 }, { id: 'b', section: 'principal', position: 5 },
      { id: 'c', section: 'calentamiento', position: 9 }, { id: 'd', section: 'principal', position: 2 }, { id: 'e', position: 1 },
    ]
    expect(sortBySection(list).map((x) => x.id)).toEqual(['c', 'e', 'd', 'b', 'a'])
  })
  it('avisa si el ejercicio pide más nivel del que tiene la persona, y no avisa sin nivel indicado', () => {
    const ex = [{ name: 'Campus', min_level: 'avanzado' }, { name: 'Lastre', min_level: 'intermedio' }, { name: 'Plancha', min_level: null }]
    expect(levelWarnings(ex, 'principiante')).toEqual(['Campus', 'Lastre'])
    expect(levelWarnings(ex, 'intermedio')).toEqual(['Campus'])
    expect(levelWarnings(ex, 'avanzado')).toEqual([])
    expect(levelWarnings(ex, null)).toEqual([])
  })
})

describe('avisos de orden y descanso', () => {
  const x = (capacity: string | null) => ({ capacity })
  it('resistencia junto a fuerza o potencia', () => {
    expect(orderWarnings([x('fuerza'), x('resistencia')])).toHaveLength(1)
    expect(orderWarnings([x('resistencia'), x('compensatorio'), x(null)])).toEqual([])
  })
  it('potencia antes que fuerza', () => {
    expect(orderWarnings([x('potencia'), x('fuerza')])[0]).toMatch(/fuerza antes que la potencia/)
    expect(orderWarnings([x('fuerza'), x('potencia')])).toEqual([])
  })
  it('dos días seguidos de dedos, aunque la sesión sea de gimnasio', () => {
    const day = (date: string, id: string, kind: string) => ({ date, session: { id, kind } })
    const days = [day('2027-01-04', 'a', 'dedos'), day('2027-01-05', 'b', 'gimnasio')]
    expect(fingersBackToBack(days)).toEqual([])
    expect(fingersBackToBack(days, new Set(['b']))).toEqual(['2027-01-05'])
  })
})

describe('temporizador con rangos y esfuerzo por serie', () => {
  it('prepara hasta el máximo de series, con las repeticiones del mínimo', () => {
    const steps = timerSteps({ sets: 3, sets_max: 5, reps: null, work_s: 10, rest_s: null, set_rest_s: 180 })
    expect(steps.filter((s) => s.kind === 'work').map((s) => s.set)).toEqual([1, 2, 3, 4, 5])
  })
  it('escribe lo hecho de lo posible', () => {
    expect(ceText([{ d: 10, p: 14 }, { d: 9, p: null }])).toBe('10(14), 9')
    expect(ceText([])).toBe('')
  })
})

describe('phaseOf', () => {
  it('agrupa cada objetivo en un color de fase', () => {
    expect(['base', 'acumulacion', 'mantenimiento', 'resistencia'].map((g) => phaseOf(g as BlockGoal))).toEqual(Array(4).fill('verde'))
    expect(['fuerza', 'potencia', 'resistencia_potencia', 'transformacion', 'realizacion'].map((g) => phaseOf(g as BlockGoal))).toEqual(Array(5).fill('morado'))
    expect(['descarga', 'tapering', 'recuperacion', 'otro'].map((g) => phaseOf(g as BlockGoal))).toEqual(Array(4).fill('gris'))
  })
})

describe('sessionSummary', () => {
  const p = (o: object) => ({ sets: null, sets_max: null, reps: null, work_s: null, rest_s: null, set_rest_s: null, ...o })

  it('cuenta ejercicios, series y minutos redondeados a 5', () => {
    // 4 series a mano (45 s) + 3 descansos de 90 s + 150 s de cambio = 10 min
    expect(sessionSummary([p({ sets: 4, reps: 6, set_rest_s: 90 })])).toEqual({ exercises: 1, sets: 4, minutes: 10 })
    // se suman 3 series de 6×7″/3″ con 3 min entre ellas
    expect(sessionSummary([p({ sets: 4, reps: 6, set_rest_s: 90 }), p({ sets: 3, reps: 6, work_s: 7, rest_s: 3, set_rest_s: 180 })]))
      .toEqual({ exercises: 2, sets: 7, minutes: 20 })
  })

  it('con rango de series usa el mínimo, y sin prescripción cuenta 10 minutos', () => {
    expect(sessionSummary([p({ sets: 4, sets_max: 6, reps: 6, set_rest_s: 90 })]).sets).toBe(4)
    expect(sessionSummary([p({})])).toEqual({ exercises: 1, sets: 0, minutes: 15 })
    expect(sessionSummary([])).toEqual({ exercises: 0, sets: 0, minutes: 0 })
  })
})

test('el esfuerzo por serie se lee en palabras y no ensucia el CE', () => {
  const sets = [{ p: null, e: 5 }, { d: 8, p: 10, e: 9 }]
  expect(ceText(sets)).toBe('8(10)')
  expect(effortText(sets)).toBe('fácil, muy duro')
})

test('sin leer: lo posterior a mi última lectura de esa conversación', () => {
  const m = (client_id: string, created_at: string) => ({ coach_id: 'k', client_id, created_at })
  const list = [m('a', '2027-01-02T10:00:00Z'), m('a', '2027-01-01T10:00:00Z'), m('b', '2027-01-01T10:00:00Z')]
  const reads = [{ coach_id: 'k', client_id: 'a', read_at: '2027-01-01T10:00:00+00:00' }]
  const active = [{ coach_id: 'k', client_id: 'a' }, { coach_id: 'k', client_id: 'b' }]
  expect(unreadMessages(list, reads, active)).toEqual([list[0], list[2]])
  // Uno eliminado no espera respuesta
  expect(unreadMessages([{ ...list[0]!, deleted_at: '2027-01-05T10:00:00Z' }, list[2]!], reads, active)).toEqual([list[2]])
  // Con la relación terminada nadie espera respuesta: no cuenta
  expect(unreadMessages(list, reads, [active[0]!])).toEqual([list[0]])
})

test('un objetivo propio es un tipo con su tono', () => {
  expect(hueOf('color-330')).toBe(330)
  expect(hueOf('dedos')).toBeNull()
  expect(kindLabel('color-15')).toBe('Objetivo propio')
  expect(kindLabel('dedos')).toBe('Dedos')
})

test('nextColor: el primero que no use otra fase, contando el que se ve; si están todos, el menos repetido', () => {
  expect(nextColor([])).toBe(140)
  expect(nextColor([{ goal: 'fuerza' }])).toBe(140)
  expect(nextColor([{ goal: 'base' }, { goal: 'fuerza' }, { goal: 'descarga' }])).toBe(60)
  expect(nextColor([{ goal: 'descarga', color: 140 }])).toBe(300)
  const all = PHASE_COLORS.map(([, color]) => ({ goal: 'base', color }))
  expect(nextColor([...all, { goal: 'base' }])).toBe(300)
})
