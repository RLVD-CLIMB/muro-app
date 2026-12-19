import { FONT_GRADES, gradeLabel, medianGrade, warmupRange } from './grades.ts'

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

describe('medianGrade', () => {
  test('sin grados devuelve null', () => {
    expect(medianGrade([])).toBeNull()
  })

  test('con un número impar devuelve el central', () => {
    expect(medianGrade([10, 12, 11])).toBe(11)
  })

  test('con un número par devuelve la mediana inferior', () => {
    expect(medianGrade([10, 13])).toBe(10)
    expect(medianGrade([13, 9, 10, 12])).toBe(10)
  })

  test('no modifica el array recibido', () => {
    const grades = [12, 10, 11]
    medianGrade(grades)
    expect(grades).toEqual([12, 10, 11])
  })
})

test('para calentar, dos números por debajo del nivel', () => {
  expect(warmupRange(4)).toEqual([0, 1])
  expect(warmupRange(0)).toEqual([0, 1])
})
