import { describe, expect, it } from 'vitest'
import { activity, addDays, bestOf, historyFor, isBetter, minutesOf, onExercise, overview, prEvents, stalls, streakWeeks, weekDays, weekStart } from '../src/dashboard/insights'
import type { Routine } from '../src/logic/contentSchema'
import { planSets } from '../src/logic/progression'
import type { SessionDoc } from '../src/sync/types'

const DAY = 86_400_000
// Lunes 7 de diciembre de 2026, 18:00
const MON = new Date(2026, 11, 7, 18).getTime()

const S = (profileId: string, startedAt: number, ex: Record<string, [number, number, boolean?][]>, dayId = 'empuje'): SessionDoc => ({
  profileId,
  routineId: profileId,
  dayId,
  dayName: dayId === 'empuje' ? 'Empuje' : 'Tirón',
  startedAt,
  finishedAt: startedAt + 50 * 60_000,
  updatedAt: startedAt,
  appVersion: 't',
  sets: Object.entries(ex).flatMap(([exerciseId, sets]) =>
    sets.map(([weight, reps, done = true], setIndex) => ({ exerciseId, exerciseName: exerciseId.toUpperCase(), setIndex, weight, reps, done, doneAt: done ? startedAt + setIndex * 60_000 : null })),
  ),
})

const routine: Routine = {
  id: 'yoli',
  name: 'R',
  days: [
    { id: 'empuje', name: 'Empuje', exercises: [{ exercise: 'press', sets: 3, reps: [8, 12] }] },
    { id: 'tiron', name: 'Tirón', exercises: [{ exercise: 'remo', sets: 3, reps: [8, 12] }] },
  ],
}

describe('mejor serie y récords', () => {
  it('más peso gana; con el mismo peso, más repes', () => {
    expect(isBetter({ weight: 40, reps: 6 }, { weight: 37.5, reps: 12 })).toBe(true)
    expect(isBetter({ weight: 40, reps: 9 }, { weight: 40, reps: 8 })).toBe(true)
    expect(isBetter({ weight: 40, reps: 8 }, { weight: 40, reps: 8 })).toBe(false)
  })

  it('el historial ignora series sin marcar y la serie que decide es la 2.ª hecha', () => {
    const data = [S('yoli', MON, { press: [[30, 12], [30, 10, false], [30, 9]] })]
    const h = historyFor(data, 'yoli', 'press')
    expect(h).toHaveLength(1)
    expect(h[0].sets).toHaveLength(2)
    expect(h[0].ref).toEqual({ weight: 30, reps: 9, setIndex: 2 })
  })

  it('la primera vez no es récord; más repes con el mismo peso tampoco; más peso que nunca sí', () => {
    const data = [
      S('yoli', MON - 2 * DAY, { press: [[30, 8], [30, 8]] }),
      S('yoli', MON, { press: [[30, 10], [30, 10]] }),
      S('yoli', MON + 2 * DAY, { press: [[30, 9], [30, 9]] }),
      S('yoli', MON + 4 * DAY, { press: [[32.5, 8], [32.5, 8]] }),
    ]
    const prs = prEvents(data)
    expect(prs).toHaveLength(1)
    expect(prs[0]).toMatchObject({ profileId: 'yoli', exerciseId: 'press', from: { weight: 30, reps: 10 }, to: { weight: 32.5, reps: 8 } })
    expect(bestOf(historyFor(data, 'yoli', 'press'))).toMatchObject({ weight: 32.5, reps: 8, date: MON + 4 * DAY })
  })
})

describe('estancado', () => {
  it('4 entrenos seguidos con el mismo peso en la serie que decide', () => {
    const data = [27.5, 30, 30, 30, 30].map((w, i) => S('jaco', MON + i * 2 * DAY, { press: [[w, 9], [w, 9], [w, 8]] }))
    expect(stalls(data, 'jaco')).toEqual([{ exerciseId: 'press', exerciseName: 'PRESS', weight: 30, sessions: 4, since: MON + 2 * DAY }])
    expect(stalls(data.slice(0, 4), 'jaco')).toEqual([])
  })
})

describe('semana, racha y actividad', () => {
  it('marca los días de esta semana', () => {
    const data = [S('celia', MON, { press: [[20, 10]] }), S('celia', MON + 3 * DAY, { press: [[20, 10]] }), S('celia', MON - DAY, { press: [[20, 10]] })]
    expect(weekDays(data, 'celia', MON + 4 * DAY)).toEqual([true, false, false, true, false, false, false])
  })

  it('la racha sigue viva si esta semana aún no ha ido', () => {
    const data = [S('celia', MON - 7 * DAY, { press: [[20, 10]] }), S('celia', MON - 14 * DAY, { press: [[20, 10]] }), S('celia', MON - 28 * DAY, { press: [[20, 10]] })]
    expect(streakWeeks(data, 'celia', MON + DAY)).toBe(2)
    expect(streakWeeks([...data, S('celia', MON, { press: [[20, 10]] })], 'celia', MON + DAY)).toBe(3)
    expect(streakWeeks(data, 'celia', MON + 8 * DAY)).toBe(0)
  })

  it('cuadrícula de 12 semanas, de lunes a domingo', () => {
    // Tras el cambio de hora de marzo, cada casilla sigue siendo su día.
    const april = new Date(2027, 3, 14).getTime()
    expect(new Date(addDays(weekStart(april), -11 * 7)).getDay()).toBe(1)
    expect(new Date(addDays(weekStart(april), -11 * 7)).getHours()).toBe(0)
    const g = activity([S('jaco', MON + 2 * DAY, { press: [[20, 10]] })], 'jaco', MON + 3 * DAY)
    expect(g).toHaveLength(12)
    expect(g[11]).toEqual([0, 0, 1, 0, 0, 0, 0])
    expect(weekStart(MON + 3 * DAY)).toBe(new Date(2026, 11, 7).getTime())
  })

  it('duración del entreno', () => {
    expect(minutesOf(S('jaco', MON, { press: [[20, 10]] }))).toBe(50)
  })
})

describe('resumen y ficha por ejercicio', () => {
  const data = [
    S('yoli', MON - 20 * DAY, { press: [[25, 10], [25, 10], [25, 9]] }),
    S('yoli', MON - 18 * DAY, { remo: [[30, 10], [30, 10]] }, 'tiron'),
    S('yoli', MON, { press: [[27.5, 10], [27.5, 10], [27.5, 9]] }),
  ]

  it('qué día le toca y cuántos entrenos lleva', () => {
    const o = overview(data, 'yoli', routine, MON + DAY)
    expect(o.last).toMatchObject({ dayName: 'Empuje', sets: 3 })
    expect(o.nextDay).toBe('Tirón')
    expect(o.last30).toBe(3)
    expect(o.prs30).toBe(1)
  })

  it('ficha: mejor serie, último, cambio y lo que le propondrá la app', () => {
    const f = onExercise(data, 'yoli', 'press', routine, 2.5, MON + DAY)
    expect(f.best).toMatchObject({ weight: 27.5, reps: 10 })
    expect(f.change30).toBe(2.5)
    // Con historia larga se compara con cómo estaba hace 30 días, no con el primer entreno de todos.
    const long = [S('yoli', MON - 300 * DAY, { press: [[20, 10]] }), S('yoli', MON - 40 * DAY, { press: [[60, 10]] }), S('yoli', MON, { press: [[60, 10]] })]
    expect(onExercise(long, 'yoli', 'press', routine, 2.5, MON + DAY).change30).toBe(0)
    expect(onExercise(long, 'yoli', 'press', routine, 2.5, MON + 60 * DAY).change30).toBeNull()
    expect(f.next?.increaseTo).toBe(30)
    expect(f.inRoutine).toBe(true)
    expect(onExercise(data, 'yoli', 'press', undefined, 2.5).next).toBeNull()
  })

  it('tras un mes sin hacerlo, la propuesta repite lo de la última vez', () => {
    const f = onExercise(data, 'yoli', 'press', routine, 2.5, MON + 40 * DAY)
    expect(f.next).toMatchObject({ afterBreak: true, increaseTo: null })
  })
})

describe('CSV', () => {
  it('una fila por serie marcada, con «;» y coma decimal, ordenado por fecha', async () => {
    const { toCsv } = await import('../src/dashboard/insights')
    const mk = (t: number, sets: [string, number, number, boolean][]) => ({
      profileId: 'yoli', routineId: 'r', dayId: 'A', dayName: 'Empuje; pecho', startedAt: t, finishedAt: t + 1, updatedAt: t, appVersion: 'x',
      sets: sets.map(([id, weight, reps, done], i) => ({ exerciseId: id, exerciseName: id, setIndex: i, weight, reps, done, doneAt: done ? t : null })),
    })
    const csv = toCsv([mk(new Date(2026, 0, 6, 18, 5).getTime(), [['press', 22.5, 10, true], ['press', 22.5, 9, false]]), mk(new Date(2026, 0, 2, 9, 0).getTime(), [['press', 20, 8, true]])], () => 'Yoli', (_id, f) => f)
    const lines = csv.replace('\ufeff', '').trim().split('\r\n')
    expect(lines[0]).toBe('Fecha;Hora;Persona;Día;Ejercicio;Serie;Peso (kg);Repes;Minutos;Velocidad (km/h);Inclinación (%)')
    expect(lines.slice(1)).toEqual(['2026-01-02;09:00;Yoli;"Empuje; pecho";press;1;20;8;;;', '2026-01-06;18:05;Yoli;"Empuje; pecho";press;1;22,5;10;;;'])
  })
})

describe('«La próxima vez» del panel = lo que propondrá la app', () => {
  const routine = { id: 'r', name: 'R', days: [{ id: 'A', name: 'A', exercises: [{ exercise: 'press', sets: 3, reps: [8, 12] as [number, number] }] }] }
  const doc = (sets: { setIndex: number; weight: number; reps: number }[]) => ({
    profileId: 'yoli', routineId: 'r', dayId: 'A', dayName: 'A', startedAt: MON, finishedAt: MON + 1, updatedAt: MON, appVersion: 'x',
    sets: sets.map((x) => ({ exerciseId: 'press', exerciseName: 'press', done: true, doneAt: MON, ...x })),
  })
  const cases: [string, { setIndex: number; weight: number; reps: number }[]][] = [
    ['se saltó la 2.ª serie', [{ setIndex: 0, weight: 30, reps: 9 }, { setIndex: 2, weight: 27.5, reps: 12 }]],
    ['hizo una serie de más', [{ setIndex: 0, weight: 30, reps: 9 }, { setIndex: 1, weight: 30, reps: 8 }, { setIndex: 2, weight: 30, reps: 8 }, { setIndex: 3, weight: 25, reps: 12 }]],
    ['solo la 1.ª', [{ setIndex: 0, weight: 30, reps: 11 }]],
    ['2.ª con 10', [{ setIndex: 0, weight: 30, reps: 11 }, { setIndex: 1, weight: 30, reps: 10 }, { setIndex: 2, weight: 30, reps: 7 }]],
  ]
  for (const [name, sets] of cases) {
    it(name, () => {
      const app = planSets({ sets: 3, reps: [8, 12], weightIncrement: 2.5, daysSinceLast: 3 }, sets.map((x) => ({ ...x, done: true })))
      const panel = onExercise([doc(sets)], 'yoli', 'press', routine, 2.5, MON + 3 * DAY).next!
      expect(panel.sets).toEqual(app.sets)
      expect(panel.increaseTo).toEqual(app.increaseTo)
    })
  }
})
