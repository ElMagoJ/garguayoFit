import { describe, expect, it } from 'vitest'
import type { LoggedSet, PlanInput } from '../src/logic/progression'
import { cheer, improvementCount, sessionReport, type ExerciseResult } from '../src/logic/wins'

const plan: PlanInput = { sets: 3, reps: [8, 12], weightIncrement: 2.5 }
const sets = (...s: [number, number][]): LoggedSet[] => s.map(([weight, reps], setIndex) => ({ setIndex, weight, reps, done: true }))
const ex = (exerciseId: string, today: LoggedSet[], previous: LoggedSet[] | null, p = plan): ExerciseResult => ({ exerciseId, plan: p, today, previous })

describe('mejoras de la sesión', () => {
  it('primera vez: no hay comparación y se cuenta como primera', () => {
    const r = sessionReport([ex('a', sets([20, 8], [20, 8], [20, 8]), null)])
    expect(r.wins).toEqual([{ kind: 'first', exerciseId: 'a' }])
    expect(r.previousVolume).toBeNull()
    expect(cheer(r, 0).title).toBe('Primer entreno apuntado')
  })

  it('más peso que la última vez', () => {
    const r = sessionReport([ex('a', sets([22.5, 8], [22.5, 8], [22.5, 8]), sets([20, 9], [20, 9], [20, 8]))])
    expect(r.wins).toContainEqual({ kind: 'weight', exerciseId: 'a', from: 20, to: 22.5 })
    expect(improvementCount(r)).toBe(1)
  })

  it('mismo peso, más veces: cuenta las veces de más con ese peso', () => {
    const r = sessionReport([ex('a', sets([20, 10], [20, 9], [20, 8]), sets([20, 9], [20, 8], [20, 8]))])
    expect(r.wins).toContainEqual({ kind: 'reps', exerciseId: 'a', weight: 20, extra: 2 })
  })

  it('series de más o saltadas no inflan las repes: se compara serie a serie', () => {
    // La última vez: 2 series de 9. Hoy: 3 de 10 y una de más con 8 → +2 (solo series 1.ª y 2.ª), no +20.
    const today = [...sets([20, 10], [20, 10], [20, 10]), { setIndex: 3, weight: 20, reps: 8, done: true }]
    const r = sessionReport([ex('a', today, sets([20, 9], [20, 9]))])
    expect(r.wins).toContainEqual({ kind: 'reps', exerciseId: 'a', weight: 20, extra: 2 })
    // Hoy se salta la 2.ª: compara 1.ª y 3.ª.
    const skip = [{ setIndex: 0, weight: 20, reps: 9, done: true }, { setIndex: 2, weight: 20, reps: 9, done: true }]
    const r2 = sessionReport([ex('a', skip, sets([20, 9], [20, 9], [20, 8]))])
    expect(r2.wins).toContainEqual({ kind: 'reps', exerciseId: 'a', weight: 20, extra: 1 })
  })

  it('peor o igual que la última vez: ninguna mejora', () => {
    const r = sessionReport([ex('a', sets([20, 8], [20, 8], [20, 8]), sets([20, 9], [20, 8], [20, 8]))])
    expect(improvementCount(r)).toBe(0)
    expect(cheer(r, 1).title).toBe('Entreno cumplido')
  })

  it('se gana subir de peso si la 2.ª serie llega a 10', () => {
    const r = sessionReport([ex('a', sets([20, 11], [20, 10], [20, 8]), sets([20, 9], [20, 9], [20, 8]))])
    expect(r.wins).toContainEqual({ kind: 'nextUp', exerciseId: 'a', to: 22.5 })
  })

  it('sin peso: compara veces', () => {
    const p = { ...plan, weightIncrement: 0 }
    const r = sessionReport([ex('a', sets([0, 12], [0, 12], [0, 10]), sets([0, 10], [0, 10], [0, 10]), p)])
    expect(r.wins).toEqual([{ kind: 'bodyReps', exerciseId: 'a', extra: 4 }])
  })

  it('suma series, veces y kilos movidos solo de lo marcado', () => {
    const today = [...sets([20, 10], [20, 10]), { setIndex: 2, weight: 20, reps: 10, done: false }]
    const r = sessionReport([ex('a', today, sets([20, 8], [20, 8], [20, 8])), ex('b', [], null)])
    expect(r).toMatchObject({ sets: 2, reps: 20, volume: 400, previousVolume: 480, exercises: 1, compared: 1 })
  })

  it('la diferencia de kilos solo compara ejercicios con una vez anterior', () => {
    const r = sessionReport([ex('a', sets([20, 10]), sets([20, 8])), ex('nuevo', sets([50, 10]), null)])
    expect(r).toMatchObject({ volume: 700, comparedVolume: 200, previousVolume: 160 })
  })

  it('la frase es estable para una misma sesión', () => {
    const r = sessionReport([ex('a', sets([22.5, 8]), sets([20, 8]))])
    expect(cheer(r, 12345)).toEqual(cheer(r, 12345))
    expect(cheer(r, 12345).title).toBe('Día de récords')
  })
})

describe('escribir un número a mano', async () => {
  const { parseTyped } = await import('../src/logic/format')
  it('acepta coma o punto y redondea', () => {
    expect(parseTyped('102,5', true)).toBe(102.5)
    expect(parseTyped('  100 ', true)).toBe(100)
    expect(parseTyped('33.75', true)).toBe(33.75)
    expect(parseTyped('12,6', false)).toBe(13)
  })
  it('rechaza lo que no es un número', () => {
    for (const t of ['', 'abc', '-5', '1,2,3', '10kg']) expect(parseTyped(t, true)).toBeNull()
  })
})

describe('fecha corta junto a la serie', async () => {
  const { shortAgo } = await import('../src/logic/dates')
  const now = new Date(2026, 11, 12, 18).getTime()
  it('hoy, ayer, hace N días y fecha corta', () => {
    expect(shortAgo(now - 3600e3, now)).toBe('hoy')
    expect(shortAgo(now - 864e5, now)).toBe('ayer')
    expect(shortAgo(now - 7 * 864e5, now)).toBe('hace 7 días')
    expect(shortAgo(new Date(2026, 9, 5).getTime(), now)).toBe('5 oct')
  })
})
