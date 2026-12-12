import { describe, expect, it } from 'vitest'
import { planSets, referenceSetIndex, type LoggedSet, type PlanInput } from '../src/logic/progression'

const input: PlanInput = { sets: 3, reps: [8, 12], weightIncrement: 2.5 }
const logged = (rows: [number, number][], done = true): LoggedSet[] =>
  rows.map(([weight, reps], setIndex) => ({ setIndex, weight, reps, done }))

describe('progresión por la 2.ª serie', () => {
  it('sin historial: peso 0 y el mínimo de veces, marcado como primera vez', () => {
    const p = planSets(input, null)
    expect(p.firstTime).toBe(true)
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toEqual(Array(3).fill({ weight: 0, reps: 8 }))
  })

  it('sin historial con peso de partida en la rutina', () => {
    expect(planSets({ ...input, startWeight: 15 }, null).sets[0]).toEqual({ weight: 15, reps: 8 })
  })

  it('las series sin marcar no cuentan como historial', () => {
    expect(planSets(input, logged([[20, 12], [20, 12]], false)).firstTime).toBe(true)
  })

  it('2.ª serie con 10 veces → sube el incremento y vuelve al mínimo', () => {
    const p = planSets(input, logged([[20, 11], [20, 10], [20, 7]]))
    expect(p.increaseTo).toBe(22.5)
    expect(p.referenceReps).toBe(10)
    expect(p.sets).toEqual(Array(3).fill({ weight: 22.5, reps: 8 }))
  })

  it('la última serie floja por cansancio no impide subir', () => {
    expect(planSets(input, logged([[20, 12], [20, 11], [20, 6]])).increaseTo).toBe(22.5)
  })

  it('2.ª serie con 9 veces → no sube aunque la 1.ª y la 3.ª lleguen; propone una vez más sin pasar del máximo', () => {
    const p = planSets(input, logged([[20, 12], [20, 9], [20, 12]]))
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toEqual([
      { weight: 20, reps: 12 },
      { weight: 20, reps: 10 },
      { weight: 20, reps: 12 },
    ])
  })

  it('la 2.ª serie sin marcar → decide la 3.ª (la nueva 2.ª); con una sola hecha no sube', () => {
    const rows = logged([[20, 12], [20, 12], [20, 12]])
    rows[1].done = false
    expect(planSets(input, rows).increaseTo).toBe(22.5)
    rows[2].done = false
    expect(planSets(input, rows).increaseTo).toBeNull()
  })

  it('sube desde el peso de la 2.ª serie', () => {
    expect(planSets(input, logged([[25, 10], [22.5, 10], [20, 10]])).increaseTo).toBe(25)
  })

  it('el umbral se puede cambiar por ejercicio (progressAt)', () => {
    expect(planSets({ ...input, progressAt: 12 }, logged([[20, 11], [20, 11], [20, 11]])).increaseTo).toBeNull()
    expect(planSets({ ...input, progressAt: 12 }, logged([[20, 12], [20, 12], [20, 8]])).increaseTo).toBe(22.5)
  })

  it('con una sola serie, decide esa', () => {
    expect(referenceSetIndex(1)).toBe(0)
    expect(planSets({ ...input, sets: 1 }, logged([[20, 10]])).increaseTo).toBe(22.5)
  })

  it('ejercicio sin peso (incremento 0) → nunca propone subir peso', () => {
    expect(planSets({ ...input, weightIncrement: 0 }, logged([[0, 15], [0, 15], [0, 15]])).increaseTo).toBeNull()
  })

  it('redondea sin errores de coma flotante', () => {
    expect(planSets({ ...input, weightIncrement: 0.1 }, logged([[0.2, 10], [0.2, 10]])).increaseTo).toBe(0.3)
  })

  it('si hoy hay más series que la última vez, las nuevas copian la última hecha (con una vez más)', () => {
    const p = planSets({ ...input, sets: 4 }, logged([[20, 9], [20, 8], [20, 8]]))
    expect(p.sets).toHaveLength(4)
    expect(p.sets[3]).toEqual({ weight: 20, reps: 9 })
  })

  it('60×7 la última vez → hoy 60×8', () => {
    const p = planSets({ sets: 1, reps: [8, 12], weightIncrement: 2.5 }, logged([[60, 7]]))
    expect(p.sets).toEqual([{ weight: 60, reps: 8 }])
  })
})

describe('casos raros de la progresión', () => {
  const at = (rows: [number, number, number][]): LoggedSet[] => rows.map(([setIndex, weight, reps]) => ({ setIndex, weight, reps, done: true }))

  it('solo hicieron 2 de 3 series: la 3.ª copia la última hecha y se decide por la 2.ª', () => {
    const p = planSets(input, at([[0, 40, 9], [1, 40, 8]]))
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toEqual([{ weight: 40, reps: 10 }, { weight: 40, reps: 9 }, { weight: 40, reps: 9 }])
  })

  it('2 de 3 series con la 2.ª en 10 → sube igual', () => {
    expect(planSets(input, at([[0, 40, 12], [1, 40, 10]])).increaseTo).toBe(42.5)
  })

  it('solo la 1.ª serie: no sube (no hay 2.ª) y las demás copian la 1.ª', () => {
    const p = planSets(input, at([[0, 40, 12]]))
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toEqual(Array(3).fill({ weight: 40, reps: 12 }))
  })

  it('se saltaron la 2.ª: decide la siguiente hecha (la nueva 2.ª)', () => {
    expect(planSets(input, at([[0, 40, 12], [2, 40, 10]])).increaseTo).toBe(42.5)
    const p = planSets(input, at([[0, 40, 12], [2, 40, 9]]))
    expect(p.increaseTo).toBeNull()
    expect(p.sets[1]).toEqual({ weight: 40, reps: 10 })
  })

  it('una serie de más no cambia cuál decide y no pasa a la siguiente vez', () => {
    const p = planSets(input, at([[0, 40, 10], [1, 40, 9], [2, 40, 8], [3, 40, 7]]))
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toHaveLength(3)
  })

  it('tras un mes sin hacerlo: lo mismo que la última vez, sin subir ni pedir una más', () => {
    const last = at([[0, 40, 12], [1, 40, 11], [2, 40, 9]])
    const p = planSets({ ...input, daysSinceLast: 30 }, last)
    expect(p.afterBreak).toBe(true)
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toEqual([{ weight: 40, reps: 12 }, { weight: 40, reps: 11 }, { weight: 40, reps: 9 }])
    expect(planSets({ ...input, daysSinceLast: 29 }, last).increaseTo).toBe(42.5)
  })

  it('una serie con menos peso del propuesto: se respeta su peso la próxima vez', () => {
    const p = planSets(input, at([[0, 40, 8], [1, 35, 9], [2, 35, 8]]))
    expect(p.sets.map((x) => x.weight)).toEqual([40, 35, 35])
  })
})
