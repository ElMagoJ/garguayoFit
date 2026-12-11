import { describe, expect, it } from 'vitest'
import { planSets, type LoggedSet, type PlanInput } from '../src/logic/progression'

const input: PlanInput = { sets: 3, reps: [10, 12], weightIncrement: 2.5 }
const logged = (rows: [number, number][], done = true): LoggedSet[] =>
  rows.map(([weight, reps], setIndex) => ({ setIndex, weight, reps, done }))

describe('doble progresión', () => {
  it('sin historial: peso 0 y el mínimo de veces, marcado como primera vez', () => {
    const p = planSets(input, null)
    expect(p.firstTime).toBe(true)
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toEqual([
      { weight: 0, reps: 10 },
      { weight: 0, reps: 10 },
      { weight: 0, reps: 10 },
    ])
  })

  it('sin historial con peso de partida en la rutina', () => {
    expect(planSets({ ...input, startWeight: 15 }, null).sets[0]).toEqual({ weight: 15, reps: 10 })
  })

  it('las series sin marcar no cuentan como historial', () => {
    expect(planSets(input, logged([[20, 12]], false)).firstTime).toBe(true)
  })

  it('todas las series en el tope del rango → sube el incremento y vuelve al mínimo', () => {
    const p = planSets(input, logged([[20, 12], [20, 12], [20, 12]]))
    expect(p.increaseTo).toBe(22.5)
    expect(p.previousWeight).toBe(20)
    expect(p.sets).toEqual(Array(3).fill({ weight: 22.5, reps: 10 }))
  })

  it('pasarse del tope también cuenta', () => {
    expect(planSets(input, logged([[20, 14], [20, 12], [20, 13]])).increaseTo).toBe(22.5)
  })

  it('una serie por debajo del tope → mantiene el peso y copia la última vez', () => {
    const p = planSets(input, logged([[20, 12], [20, 12], [20, 11]]))
    expect(p.increaseTo).toBeNull()
    expect(p.sets).toEqual([
      { weight: 20, reps: 12 },
      { weight: 20, reps: 12 },
      { weight: 20, reps: 11 },
    ])
  })

  it('falta una serie (se hicieron 2 de 3) → no sube; la que falta copia la última hecha', () => {
    const p = planSets(input, logged([[20, 12], [20, 12]]))
    expect(p.increaseTo).toBeNull()
    expect(p.sets[2]).toEqual({ weight: 20, reps: 12 })
  })

  it('pesos distintos entre series → no sube aunque lleguen al tope', () => {
    expect(planSets(input, logged([[20, 12], [20, 12], [17.5, 12]])).increaseTo).toBeNull()
  })

  it('ejercicio sin peso (incremento 0) → nunca propone subir peso', () => {
    expect(planSets({ ...input, weightIncrement: 0 }, logged([[0, 12], [0, 12], [0, 12]])).increaseTo).toBeNull()
  })

  it('redondea sin errores de coma flotante (0,1 + 0,2)', () => {
    const p = planSets({ ...input, weightIncrement: 0.1 }, logged([[0.2, 12], [0.2, 12], [0.2, 12]]))
    expect(p.increaseTo).toBe(0.3)
  })

  it('si hoy hay más series que la última vez, las nuevas copian la última hecha', () => {
    const p = planSets({ ...input, sets: 4 }, logged([[20, 11], [20, 10], [20, 10]]))
    expect(p.sets).toHaveLength(4)
    expect(p.sets[3]).toEqual({ weight: 20, reps: 10 })
  })

  it('si hoy hay menos series, se evalúan solo las previstas', () => {
    expect(planSets({ ...input, sets: 2 }, logged([[20, 12], [20, 12], [20, 8]])).increaseTo).toBe(22.5)
  })
})
