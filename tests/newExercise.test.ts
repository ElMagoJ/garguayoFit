import { describe, expect, it } from 'vitest'
import exercises from '../content/exercises.json'
import { validateContent } from '../src/logic/contentSchema'
import { addExerciseToJson, draftProblems, exerciseIdFrom, type NewExerciseDraft } from '../src/logic/newExercise'
import { musclesFromSource } from '../src/logic/muscles'
import { applyEdit, sanitizeRemote } from '../src/logic/remoteContent'

const draft: NewExerciseDraft = { name: 'Curl de bíceps con barra Z', muscles: ['biceps', 'antebrazo'], accessory: 'Barra Z', pulleyHeight: null, weightIncrement: 2.5 }

describe('alta de ejercicios desde el panel', () => {
  it('saca un id legible y no repite', () => {
    expect(exerciseIdFrom('Curl de bíceps', [])).toBe('curl-de-biceps')
    expect(exerciseIdFrom('Curl de bíceps', ['curl-de-biceps', 'curl-de-biceps-2'])).toBe('curl-de-biceps-3')
    expect(exerciseIdFrom('¡¡!!', [])).toBe('ejercicio')
  })

  it('añade el ejercicio y el resultado pasa la validación', () => {
    const json = JSON.stringify(exercises)
    const out = addExerciseToJson(json, draft, { path: null })
    const data = JSON.parse(out.json)
    expect(data.exercises).toHaveLength(exercises.exercises.length + 1)
    const ex = data.exercises.at(-1)
    expect(ex).toMatchObject({ id: 'curl-de-biceps-con-barra-z', muscles: ['biceps', 'antebrazo'], media: { type: 'gif', src: null } })
    expect(validateContent(data, { profiles: [{ id: 'p', name: 'p', routine: 'r' }], routines: [{ id: 'r', name: 'r', days: [{ id: 'd', name: 'D', exercises: [{ exercise: ex.id, sets: 3, reps: [8, 12] }] }] }] }, () => true)).toEqual([])
  })

  it('un vídeo propio queda como vídeo', () => {
    const out = addExerciseToJson(JSON.stringify(exercises), draft, { path: 'media/videos/x.mp4' })
    expect(JSON.parse(out.json).exercises.at(-1).media).toEqual({ type: 'video', src: 'media/videos/x.mp4', poster: null })
  })

  it('pide nombre, músculo y un incremento razonable', () => {
    expect(draftProblems({ ...draft, name: ' ', muscles: [], weightIncrement: 80 })).toHaveLength(3)
    expect(draftProblems(draft)).toEqual([])
  })
})

describe('músculos', () => {
  it('traduce los de la base libre y deduce la cabeza del hombro por el nombre', () => {
    expect(musclesFromSource(['shoulders'], [], 'Cable Lateral Raise')).toEqual(['hombro-medio'])
    expect(musclesFromSource(['shoulders'], [], 'Reverse Machine Flyes')).toEqual(['hombro-posterior'])
    expect(musclesFromSource(['chest'], ['shoulders', 'triceps'], 'Incline Press')).toEqual(['pecho', 'hombro-anterior', 'triceps'])
    expect(musclesFromSource(['neck'], [])).toEqual([])
    expect(musclesFromSource(['adductors'], [])).toEqual(['aductores'])
  })

  it('el panel puede cambiarlos y un valor raro se ignora', () => {
    const ok = sanitizeRemote({ edits: { 'curl-bayesian': { muscles: ['antebrazo', 'biceps'] } } }, exercises as never, [], () => true)
    expect(ok.errors).toEqual([])
    const ex = applyEdit(exercises.exercises.find((e) => e.id === 'curl-bayesian') as never, ok.content.edits['curl-bayesian'])
    expect(ex.muscles).toEqual(['biceps', 'antebrazo'])
    const bad = sanitizeRemote({ edits: { 'curl-bayesian': { muscles: ['pierna'] } } }, exercises as never, [], () => true)
    expect(bad.errors).toHaveLength(1)
  })

  it('todos los ejercicios de fuerza del catálogo tienen músculos', () => {
    expect(exercises.exercises.filter((e) => (e as { kind?: string }).kind !== 'cardio' && !(e as { muscles?: string[] }).muscles?.length).map((e) => e.id)).toEqual([])
  })
})

import { muscleSets, routineMuscleSets } from '../src/dashboard/logic'
describe('series por músculo', () => {
  const musclesOf = (id: string) => ({ press: ['pecho', 'triceps'], ext: ['triceps'], curl: ['biceps'] })[id]
  it('suma las series de cada ejercicio en sus músculos', () => {
    const m = muscleSets([{ exercise: 'press', sets: 3, reps: [8, 12] }, { exercise: 'ext', sets: 4, reps: [8, 12] }, { exercise: 'raro', sets: 3, reps: [8, 12] }], musclesOf)
    expect(Object.fromEntries(m)).toEqual({ pecho: 3, triceps: 7 })
  })
  it('y por vuelta de rutina', () => {
    const r = { id: 'r', name: 'r', days: [{ id: 'a', name: 'A', exercises: [{ exercise: 'press', sets: 3, reps: [8, 12] as [number, number] }] }, { id: 'b', name: 'B', exercises: [{ exercise: 'curl', sets: 2, reps: [8, 12] as [number, number] }, { exercise: 'ext', sets: 2, reps: [8, 12] as [number, number] }] }] }
    expect(Object.fromEntries(routineMuscleSets(r, musclesOf))).toEqual({ pecho: 3, triceps: 5, biceps: 2 })
  })
})
