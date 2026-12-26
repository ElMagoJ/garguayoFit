import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { routineWarnings, validateContent, type ExercisesFile, type RoutinesFile } from '../src/logic/contentSchema'

const root = resolve(import.meta.dirname, '..', 'content')
const read = (f: string) => JSON.parse(readFileSync(resolve(root, f), 'utf8'))

describe('contenido', () => {
  it('el contenido real es válido', () => {
    expect(validateContent(read('exercises.json'), read('routines.json'), (p) => existsSync(resolve(root, p)))).toEqual([])
  })

  it('detecta ejercicios inexistentes, rangos mal puestos y rutinas que faltan', () => {
    const ex: ExercisesFile = {
      exercises: [
        { id: 'a', name: 'A', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 2.5, media: { type: 'video', src: null } },
      ],
    }
    const ro: RoutinesFile = {
      profiles: [{ id: 'p', name: 'P', routine: 'nope' }],
      routines: [{ id: 'r', name: 'R', days: [{ id: 'A', name: 'Día A', exercises: [{ exercise: 'b', sets: 3, reps: [12, 10] }] }] }],
    }
    const errors = validateContent(ex, ro, () => true).join('\n')
    expect(errors).toMatch(/"b": ese ejercicio no está/)
    expect(errors).toMatch(/"reps"\) deben ser/)
    expect(errors).toMatch(/la rutina "nope" no existe/)
  })
  it('perfiles ocultos: "hidden" tiene que ser booleano y al menos uno tiene que verse', () => {
    const ex: ExercisesFile = { exercises: [] }
    const base = { routines: [{ id: 'r', name: 'R', days: [{ id: 'A', name: 'Día A', exercises: [] }] }] }
    const oculto = validateContent(ex, { ...base, profiles: [{ id: 'p', name: 'P', routine: 'r', hidden: true }] }, () => true).join('\n')
    expect(oculto).toMatch(/Todos los perfiles están ocultos/)
    const raro = validateContent(ex, { ...base, profiles: [{ id: 'p', name: 'P', routine: 'r', hidden: 'sí' as unknown as boolean }] }, () => true).join('\n')
    expect(raro).toMatch(/"hidden" tiene que ser true o false/)
  })

  it('el perfil de pruebas existe, está oculto y la familia sí se ve', () => {
    const ro: RoutinesFile = read('routines.json')
    expect(ro.profiles.find((p) => p.id === 'pruebas')?.hidden).toBe(true)
    expect(ro.profiles.filter((p) => !p.hidden).map((p) => p.id)).toEqual(['jaco', 'yoli', 'celia'])
  })

  it('el mismo ejercicio dos veces en un día no se admite (compartirían series)', () => {
    const ex: ExercisesFile = {
      exercises: [{ id: 'a', name: 'A', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 2.5, media: { type: 'video', src: null } }],
    }
    const ro: RoutinesFile = {
      profiles: [{ id: 'p', name: 'P', routine: 'r' }],
      routines: [{ id: 'r', name: 'R', days: [{ id: 'A', name: 'Día A', exercises: [{ exercise: 'a', sets: 3, reps: [8, 12] }, { exercise: 'a', sets: 2, reps: [8, 12] }] }] }],
    }
    expect(validateContent(ex, ro, () => true).join('\n')).toMatch(/dos veces en el mismo día/)
  })

  it('avisa de rangos con los que la subida de peso no funciona', () => {
    const day = (reps: [number, number], progressAt?: number) => ({
      id: 'r', name: 'R', days: [{ id: 'A', name: 'Día A', exercises: [{ exercise: 'a', sets: 3, reps, progressAt }] }],
    })
    expect(routineWarnings(day([8, 12]))).toEqual([])
    expect(routineWarnings(day([10, 12])).join()).toMatch(/subiría de peso cada semana/)
    expect(routineWarnings(day([6, 8])).join()).toMatch(/nunca propondrá subir/)
    expect(routineWarnings(day([12, 15], 15))).toEqual([])
  })
})
