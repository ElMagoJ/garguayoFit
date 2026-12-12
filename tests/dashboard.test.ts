import { describe, expect, it } from 'vitest'
import { addDay, appUrlFrom, asPlanFor, move, newDayId, newToken, progressByExercise, realSessions, summarize, updateExercise } from '../src/dashboard/logic'
import type { Routine } from '../src/logic/contentSchema'
import { parseProfileLink } from '../src/logic/link'
import type { SessionDoc } from '../src/sync/types'

const DAY = 86_400_000
const session = (profileId: string, startedAt: number, sets: [string, number, number, boolean][]): SessionDoc => ({
  profileId,
  routineId: profileId,
  dayId: 'a',
  dayName: 'A',
  startedAt,
  finishedAt: startedAt + 3600_000,
  updatedAt: startedAt,
  appVersion: 't',
  sets: sets.map(([exerciseId, weight, reps, done], i) => ({ exerciseId, exerciseName: exerciseId.toUpperCase(), setIndex: i % 3, weight, reps, done, doneAt: done ? startedAt : null })),
})

const routine: Routine = { id: 'ppl', sample: true, name: 'PPL', days: [{ id: 'empuje', name: 'Empuje', exercises: [{ exercise: 'x', sets: 3, reps: [8, 12] }] }] }

describe('dashboard: entrenos', () => {
  const data = [
    session('yoli', 1 * DAY, [['polea', 20, 12, true], ['polea', 22.5, 10, true], ['polea', 20, 8, true]]),
    session('yoli', 3 * DAY, [['polea', 22.5, 9, true], ['polea', 22.5, 8, true], ['polea', 22.5, 7, false]]),
    session('yoli', 2 * DAY, [['polea', 20, 10, false]]), // vacío (desmarcado)
    session('jaco', 2 * DAY, [['prensa', 60, 10, true]]),
  ]

  it('oculta los entrenos vacíos y ordena del más reciente', () => {
    expect(realSessions(data).map((s) => s.startedAt)).toEqual([3 * DAY, 2 * DAY, 1 * DAY])
  })

  it('el mismo entreno subido con dos códigos sale una vez (la versión más nueva)', () => {
    const a = session('jaco', 5 * DAY, [['prensa', 60, 10, true]])
    const b = { ...a, updatedAt: a.updatedAt + 1, sets: [{ ...a.sets[0], weight: 65 }] }
    const r = realSessions([a, b])
    expect(r).toHaveLength(1)
    expect(r[0].sets[0].weight).toBe(65)
  })

  it('la evolución usa el peso de la 2.ª serie', () => {
    const p = progressByExercise(data, 'yoli').get('polea')!
    expect(p.points.map((x) => x.weight)).toEqual([22.5, 22.5])
    expect(p.points[0].sets).toHaveLength(3)
    expect(p.points[1].sets).toHaveLength(2)
  })

  it('resumen por persona', () => {
    const [jaco, yoli, celia] = summarize(data, ['jaco', 'yoli', 'celia'], 10 * DAY)
    expect(yoli).toMatchObject({ lastAt: 3 * DAY, total: 2, last30: 2 })
    expect(jaco.total).toBe(1)
    expect(celia).toMatchObject({ lastAt: null, total: 0 })
  })
})

describe('dashboard: edición de rutinas', () => {
  it('mover dentro de los límites', () => {
    expect(move([1, 2, 3], 0, 2)).toEqual([2, 3, 1])
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
  })

  it('ids de día únicos y sin tildes', () => {
    expect(newDayId(routine, 'Tirón')).toBe('tiron')
    expect(newDayId(routine, 'Empuje')).toBe('empuje-2')
    expect(addDay(routine, 'Pierna', 'x').days[1]).toMatchObject({ id: 'pierna', name: 'Pierna' })
  })

  it('quita los opcionales vacíos', () => {
    const r = updateExercise(routine, 0, 0, { startWeight: NaN, progressAt: 12 })
    expect(r.days[0].exercises[0]).toEqual({ exercise: 'x', sets: 3, reps: [8, 12], progressAt: 12 })
    expect(routine.days[0].exercises[0].progressAt).toBeUndefined() // inmutable
  })

  it('la rutina guardada lleva el id de la persona y pierde la marca de ejemplo', () => {
    const p = asPlanFor(routine, 'yoli', 'Yoli')
    expect(p.id).toBe('yoli')
    expect(p.sample).toBeUndefined()
    expect(p.name).toBe('Rutina de Yoli')
    expect(asPlanFor({ ...routine, sample: undefined, name: 'Mi PPL' }, 'yoli', 'Yoli').name).toBe('Mi PPL')
  })
})

describe('dashboard: enlaces', () => {
  it('el código generado es válido para el enlace personal', () => {
    const t = newToken()
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(parseProfileLink(`#celia.${t}`, ['celia'])).toEqual({ profileId: 'celia', token: t })
  })

  it('la app está en la misma carpeta que el dashboard', () => {
    expect(appUrlFrom('https://x.github.io/garguayofit/dashboard.html?demo#a')).toBe('https://x.github.io/garguayofit/')
    expect(appUrlFrom('http://localhost:5173/dashboard.html')).toBe('http://localhost:5173/')
  })
})
