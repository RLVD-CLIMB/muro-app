import { FONT_GRADES, gradeLabel, warmupRange } from './grades.ts'

describe('FONT_GRADES', () => {
  test('tiene las 22 graduaciones de 4 a 8C+ en orden', () => {
    expect(FONT_GRADES).toHaveLength(22)
    expect(FONT_GRADES[0]).toBe('4')
    expect(FONT_GRADES[21]).toBe('8C+')
  })
})

describe('gradeLabel', () => {
  test('convierte el índice en su etiqueta', () => {
    expect(gradeLabel(10)).toBe('7A')
    expect(gradeLabel(4)).toBe('6A')
  })

  test('lanza un error con un índice fuera de rango', () => {
    expect(() => gradeLabel(22)).toThrow(RangeError)
    expect(() => gradeLabel(-1)).toThrow(RangeError)
    expect(() => gradeLabel(1.5)).toThrow(RangeError)
  })
})

test('para calentar, dos números por debajo del nivel', () => {
  expect(warmupRange(4)).toEqual([0, 1])
  expect(warmupRange(0)).toEqual([0, 1])
})
