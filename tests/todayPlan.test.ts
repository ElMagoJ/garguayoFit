import { describe, expect, it } from 'vitest'
import type { Routine } from '../src/logic/contentSchema'
import { addAfter, exerciseParams, planChanges, swapIn, todayExercises } from '../src/logic/todayPlan'

const routine: Routine = {
  id: 'r',
  name: 'R',
  days: [
    { id: 'a', name: 'A', exercises: [{ exercise: 'press', sets: 4, reps: [6, 10], startWeight: 20 }, { exercise: 'aperturas', sets: 3, reps: [8, 12] }] },
    { id: 'b', name: 'B', exercises: [{ exercise: 'curl', sets: 2, reps: [10, 15], progressAt: 12 }] },
  ],
}
const day = routine.days[0]

describe('lista de ejercicios de hoy', () => {
  it('sin cambios es la del día', () => {
    expect(todayExercises(day, routine)).toBe(day.exercises)
  })
  it('un ejercicio de otro día trae sus series y repes; uno nuevo, 3 × 6-10', () => {
    expect(exerciseParams('curl', day, routine)).toEqual({ exercise: 'curl', sets: 2, reps: [10, 15], progressAt: 12 })
    expect(exerciseParams('gluteo-polea', day, routine)).toEqual({ exercise: 'gluteo-polea', sets: 3, reps: [6, 10] })
    expect(exerciseParams('press', day, routine).startWeight).toBe(20)
  })
  it('cambiar y añadir', () => {
    const ids = ['press', 'aperturas']
    expect(swapIn(ids, 1, 'gluteo-polea')).toEqual(['press', 'gluteo-polea'])
    expect(swapIn(ids, 1, 'press')).toBe(ids)
    expect(addAfter(ids, 0, 'curl')).toEqual(['press', 'curl', 'aperturas'])
    expect(addAfter(ids, 5, 'curl')).toEqual(['press', 'aperturas', 'curl'])
    expect(addAfter(ids, 0, 'press')).toBe(ids)
    expect(todayExercises(day, routine, ['press', 'gluteo-polea', 'press']).map((e) => e.exercise)).toEqual(['press', 'gluteo-polea'])
  })
  it('qué cambió respecto a la rutina', () => {
    expect(planChanges(['press', 'aperturas'], ['press', 'gluteo-polea'])).toEqual({ added: ['gluteo-polea'], skipped: ['aperturas'] })
  })
})

import { applyGymChange, gymChanges } from '../src/dashboard/logic'
import type { SessionDoc } from '../src/sync/types'
describe('panel: cambios hechos en el gimnasio', () => {
  const doc = (exs: string[], startedAt = 100): SessionDoc => ({
    profileId: 'yoli', routineId: 'r', dayId: 'a', dayName: 'A', startedAt, finishedAt: startedAt + 1, updatedAt: startedAt + 1, appVersion: 't',
    sets: exs.map((e, i) => ({ exerciseId: e, exerciseName: e, setIndex: 0, weight: 10, reps: 10, done: true, doneAt: startedAt + i })),
  })
  it('detecta lo que hicieron fuera de la rutina y lo que se saltaron', () => {
    const ch = gymChanges([doc(['press', 'gluteo-polea']), doc(['press', 'aperturas'], 200)], () => routine, 0)
    expect(ch).toEqual([expect.objectContaining({ profileId: 'yoli', added: ['gluteo-polea'], skipped: ['aperturas'], dayName: 'A' })])
    expect(gymChanges([doc(['press', 'gluteo-polea'])], () => routine, 1000)).toEqual([])
    // Lo anterior a la última rutina guardada de esa persona no cuenta.
    expect(gymChanges([doc(['press', 'gluteo-polea'])], () => routine, (id) => (id === 'yoli' ? 500 : 0))).toEqual([])
  })
  it('lo pasa a la rutina en lugar de otro o al final', () => {
    const r1 = applyGymChange(routine, 'a', 'gluteo-polea', 'aperturas')
    expect(r1.days[0].exercises.map((e) => e.exercise)).toEqual(['press', 'gluteo-polea'])
    expect(r1.days[0].exercises[1]).toEqual({ exercise: 'gluteo-polea', sets: 3, reps: [6, 10] })
    const r2 = applyGymChange(routine, 'a', 'curl', null)
    expect(r2.days[0].exercises.at(-1)).toEqual({ exercise: 'curl', sets: 2, reps: [10, 15], progressAt: 12 })
    expect(routine.days[0].exercises).toHaveLength(2)
    expect(applyGymChange(routine, 'a', 'press', null).days[0].exercises).toHaveLength(2)
  })
})
