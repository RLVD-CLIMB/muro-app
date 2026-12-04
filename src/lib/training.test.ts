import { describe, expect, it } from 'vitest'
import { addDays, monthGrid, mondayOf, planDays, planEnd, prescriptionText, videoSource, videoThumb, type PlanBlock, type PlanSession } from './training.ts'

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
      rpe_target: 8, grade_min: null, grade_max: null })).toBe('4 × 6 · +20 kg · RPE 8 · descanso 1′30″')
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
