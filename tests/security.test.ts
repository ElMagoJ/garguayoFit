import { describe, expect, it, vi } from 'vitest'
import { parseBackup } from '../src/db/backup'
import { DB_VERSION } from '../src/db/schema'
import { planCardio } from '../src/logic/cardio'
import { parseProfileLink } from '../src/logic/link'
import { setRemoteContent } from '../src/content'
import { cleanSession } from '../src/sync/cleanSession'

vi.mock('../src/content', () => import('./fixtures/content'))

const good = {
  profileId: 'madre', routineId: 'r', dayId: 'A', dayName: 'Día A', startedAt: 1_790_000_000_000, finishedAt: null, updatedAt: 1_790_000_001_000, appVersion: 't',
  sets: [{ exerciseId: 'prensa', exerciseName: 'Prensa', setIndex: 0, weight: 20, reps: 10, done: true, doneAt: 1_790_000_000_500 }],
}

describe('datos hostiles o rotos', () => {
  it('un entreno bueno pasa igual, también con cinta', () => {
    expect(cleanSession(good)).toEqual(good)
    const c = { ...good, sets: [{ ...good.sets[0], weight: 0, reps: 0, minutes: 30, speed: 5.5, incline: 2 }] }
    expect(cleanSession(c)).toEqual(c)
  })
  it('las series raras se quitan y los entrenos raros se ignoran', () => {
    const sets = [null, 5, [], { ...good.sets[0], weight: '=1+1' }, { ...good.sets[0], reps: NaN }, { ...good.sets[0], exerciseId: {} }, good.sets[0]]
    expect(cleanSession({ ...good, sets })?.sets).toEqual(good.sets)
    expect(cleanSession({ ...good, sets: [{ ...good.sets[0], exerciseName: { a: 1 } }] })?.sets[0].exerciseName).toBe('prensa')
    expect(cleanSession({ ...good, sets: [{ ...good.sets[0], minutes: 'x', speed: {}, incline: 1 }] })?.sets[0]).not.toHaveProperty('minutes')
    for (const bad of [null, 'x', [], { ...good, startedAt: 9e15 }, { ...good, sets: 'x' }, { ...good, profileId: 3 }]) expect(cleanSession(bad)).toBeNull()
  })
  it('un punto de partida con claves de más no las cuela en la base de datos', () => {
    const start = { minutes: 20, speed: 4, incline: 0, sessionId: 999, weight: 77 }
    expect(planCardio(1, start, null).sets).toEqual([{ minutes: 20, speed: 4, incline: 0 }])
  })
  it('una rutina remota con huecos se ignora sin lanzar nada', () => {
    for (const days of [[null], [{ id: 'a', name: 'A', exercises: [null] }]])
      expect(setRemoteContent({ plans: { madre: { updatedAt: 1, routine: { id: 'x', name: 'X', days } } } }).join()).toMatch(/ignorada/)
    setRemoteContent(null)
  })
  it('un enlace cortado no rompe la app', () => {
    expect(parseProfileLink('#%', ['madre'])).toBeNull()
  })
  it('una copia con la lista de ejercicios rota se rechaza', () => {
    const b = (x: object) => JSON.stringify({ app: 'garguayofit', kind: 'backup', dbVersion: DB_VERSION, exportedAt: '', settings: [], sessions: [], sets: [], ...x })
    expect(() => parseBackup(b({ sessions: [{ id: 1, profileId: 'madre', startedAt: 1, exercises: 5 }] }))).toThrow(/dañad/)
    expect(() => parseBackup(b({ sessions: [null] }))).toThrow(/dañad/)
    expect(() => parseBackup(b({ settings: [{ value: 1 }] }))).toThrow(/dañad/)
  })
})
