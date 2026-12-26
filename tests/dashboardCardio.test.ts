import { describe, expect, it } from 'vitest'
import { CARDIO_FILTER, filterExercises, muscleCounts } from '../src/dashboard/catalogUtils'
import { bestOf, historyFor, onExercise, overview, prEvents, stalls, toCsv } from '../src/dashboard/insights'
import { applyGymChange, countDone, countText, groupByExercise, newRow, progressByExercise, swapExercise, updateExercise } from '../src/dashboard/logic'
import { DEFAULT_CARDIO, planCardio } from '../src/logic/cardio'
import { validateContent, type Exercise, type Routine } from '../src/logic/contentSchema'
import type { SessionDoc } from '../src/sync/types'

const DAY = 86_400_000
const T0 = new Date(2026, 11, 7, 18).getTime()
const V = { minutes: 30, speed: 5.5, incline: 2 }
const isCardio = (id: string) => id === 'cinta'

/** Tramos de cinta (con lo que sea dentro) y, si se pide, una serie de press. */
const doc = (startedAt: number, tramos: Record<string, unknown>[], press?: number): SessionDoc => ({
  profileId: 'yoli', routineId: 'r', dayId: 'a', dayName: 'A', startedAt, finishedAt: startedAt + 60_000, updatedAt: startedAt, appVersion: 't',
  sets: [
    ...(press ? [{ exerciseId: 'press', exerciseName: 'Press', setIndex: 0, weight: press, reps: 8, done: true, doneAt: startedAt }] : []),
    ...tramos.map((v, setIndex) => ({ exerciseId: 'cinta', exerciseName: 'Cinta', setIndex, weight: 0, reps: 0, done: true, doneAt: startedAt, ...v })),
  ],
})
const BAD: Record<string, unknown>[] = [{}, { ...V, minutes: '30' }, { ...V, speed: NaN }, { ...V, incline: {} }, { ...V, minutes: null }, { ...V, minutes: 1e9 }]

const routine = (extra?: Partial<Routine['days'][0]['exercises'][0]>): Routine => ({
  id: 'r',
  name: 'R',
  days: [{ id: 'a', name: 'A', exercises: [{ exercise: 'press', sets: 4, reps: [8, 12], startWeight: 20, progressAt: 12 }, { exercise: 'cinta', sets: 1, reps: [1, 1], ...extra }] }, { id: 'b', name: 'B', exercises: [{ exercise: 'remo', sets: 3, reps: [6, 10] }] }],
})

describe('panel, cardio: historial', () => {
  it('conserva los datos y suma los minutos del día; el mejor día es el de más minutos', () => {
    const data = [doc(T0, [{ ...V, minutes: 20 }]), doc(T0 + DAY, [V, { ...V, minutes: 5 }]), doc(T0 + 2 * DAY, [{ ...V, minutes: 25 }])]
    const h = historyFor(data, 'yoli', 'cinta', true)
    expect(h.map((x) => x.ref.minutes)).toEqual([20, 35, 25])
    expect(h[0].sets).toEqual([{ weight: 0, reps: 0, setIndex: 0, ...V, minutes: 20 }])
    expect(bestOf(h)).toMatchObject({ minutes: 35, date: T0 + DAY })
    const p = progressByExercise(data, 'yoli', isCardio).get('cinta')!
    expect(p.points.map((x) => x.minutes)).toEqual([20, 35, 25])
    expect(p.points[1].sets).toHaveLength(2)
    expect(groupByExercise(data[0])[0].sets[0]).toMatchObject({ ...V, minutes: 20 })
  })
  it('un tramo sin marcar no cuenta', () => {
    expect(historyFor([doc(T0, [V, { ...V, done: false }])], 'yoli', 'cinta', true)[0].ref.minutes).toBe(30)
  })
  it('datos rotos: se ignoran sin romper ni inventar nada', () => {
    for (const bad of BAD) {
      expect(historyFor([doc(T0, [bad])], 'yoli', 'cinta', true)).toEqual([])
      expect(progressByExercise([doc(T0, [bad])], 'yoli', isCardio).size).toBe(0)
      expect(historyFor([doc(T0, [bad, V])], 'yoli', 'cinta', true)[0]).toMatchObject({ ref: { minutes: 30 }, sets: [{ setIndex: 1, ...V }] })
      expect(Object.keys(groupByExercise(doc(T0, [bad]))[0].sets[0]).sort()).toEqual(['done', 'reps', 'setIndex', 'weight'])
    }
  })
  it('ni récords ni estancamientos, aunque el documento traiga un peso', () => {
    const data = [0, 1, 2, 3, 4].map((i) => doc(T0 + i * DAY, [{ ...V, weight: i < 4 ? 40 : 50 }], 30))
    expect(prEvents(data, isCardio)).toEqual([])
    expect(stalls(data, 'yoli', 4, isCardio).map((s) => s.exerciseId)).toEqual(['press'])
    expect(overview(data, 'yoli', undefined, T0 + 5 * DAY, isCardio)).toMatchObject({ prs30: 0, last: { sets: 1, tramos: 1 } })
  })
  it('cuenta series y tramos por separado', () => {
    expect(countText(countDone(doc(T0, [V], 30), isCardio))).toBe('1 serie · 1 tramo de cardio')
    expect(countText(countDone(doc(T0, [V, V]), isCardio))).toBe('2 tramos de cardio')
    expect(countText({ sets: 9, tramos: 0 })).toBe('9 series')
  })
})

describe('panel, cardio: la próxima vez', () => {
  it('lo mismo que propondrá la app (planCardio), en su posición', () => {
    const done = [{ ...V, setIndex: 0 }, { ...V, minutes: 5, setIndex: 2 }]
    const f = onExercise([doc(T0, done)], 'yoli', 'cinta', routine({ sets: 3 }), 0, T0 + 60 * DAY, true)
    const app = planCardio(3, undefined, done.map((x) => ({ ...x, done: true })))
    expect(f.next).toEqual({ sets: app.sets.map((v) => ({ weight: 0, reps: 0, ...v })), increaseTo: null, afterBreak: false })
    expect(f.change30).toBeNull()
  })
  it('la primera vez, el punto de partida de la rutina; si está roto, el normal', () => {
    expect(onExercise([], 'yoli', 'cinta', routine({ cardio: V }), 0, T0, true).next!.sets).toEqual([{ weight: 0, reps: 0, ...V }])
    expect(onExercise([], 'yoli', 'cinta', routine({ cardio: { ...V, speed: NaN } }), 0, T0, true).next!.sets).toEqual([{ weight: 0, reps: 0, ...DEFAULT_CARDIO }])
  })
})

describe('panel, cardio: CSV', () => {
  const rows = (d: SessionDoc[], name = 'Cinta') => toCsv(d, () => 'Yoli', () => name, isCardio).trim().split('\r\n').slice(1).map((r) => r.split(';').slice(4))
  it('peso y repes vacíos y los tres datos al final', () => {
    expect(rows([doc(T0, [V])])).toEqual([['Cinta', '1', '', '', '30', '5,5', '2']])
  })
  it('datos rotos: celdas vacías', () => {
    for (const bad of BAD) expect(rows([doc(T0, [bad])])).toEqual([['Cinta', '1', '', '', '', '', '']])
  })
  it('nada se ejecuta como fórmula en Excel, ni en los nombres ni en los números', () => {
    for (const n of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1']) expect(rows([doc(T0, [V])], n)[0][0]).toBe(`'${n}`)
    const evil = doc(T0, [], 30)
    Object.assign(evil.sets[0], { weight: '=1+1', reps: '@x' })
    expect(rows([evil])).toEqual([['Cinta', '1', '', '', '', '', '']])
  })
})

describe('panel, cardio: rutinas', () => {
  it('cambiar entre fuerza y cardio empieza la fila de cero, en los dos sentidos', () => {
    const r = swapExercise({ ...routine(), days: [{ id: 'a', name: 'A', exercises: [routine().days[0].exercises[0]] }] }, 0, 0, 'cinta', isCardio)
    expect(r.days[0].exercises).toEqual([{ exercise: 'cinta', sets: 1, reps: [1, 1], cardio: DEFAULT_CARDIO }])
    expect(swapExercise(r, 0, 0, 'remo', isCardio).days[0].exercises).toEqual([{ exercise: 'remo', sets: 3, reps: [6, 10] }])
  })
  it('entre dos de fuerza se quedan series y repes, pero no el peso inicial (era del otro)', () => {
    expect(swapExercise(routine(), 0, 0, 'remo', isCardio).days[0].exercises[0]).toEqual({ exercise: 'remo', sets: 4, reps: [8, 12], progressAt: 12 })
  })
  it('vaciar un campo da un error de validación, y sin cardio no queda la clave', () => {
    const cat = ['press', 'remo', 'cinta'].map((id): Exercise => ({ id, name: id, photo: null, accessory: null, pulleyHeight: null, weightIncrement: 0, media: { type: 'gif', src: null }, ...(isCardio(id) ? { kind: 'cardio' as const } : {}) }))
    const check = (r: Routine) => validateContent({ exercises: cat }, { profiles: [{ id: 'p', name: 'P', routine: 'r' }], routines: [r] }, () => true)
    expect(check(updateExercise(routine(), 0, 1, { cardio: { ...V, minutes: NaN } })).join()).toMatch(/no son válidas/)
    expect(check(updateExercise(routine(), 0, 1, { cardio: V }))).toEqual([])
    expect(updateExercise(routine(), 0, 1, { cardio: undefined }).days[0].exercises[1]).not.toHaveProperty('cardio')
  })
  it('las filas nuevas no comparten objetos con los valores por defecto', () => {
    expect(newRow('cinta', true).cardio).not.toBe(DEFAULT_CARDIO)
  })
  it('pasar la cinta del gimnasio a la rutina guarda lo que hizo', () => {
    const base = routine()
    const without = { ...base, days: [{ ...base.days[0], exercises: [base.days[0].exercises[0]] }, base.days[1]] }
    const add = (did?: object[]) => applyGymChange(without, 'a', 'cinta', null, isCardio, did).days[0].exercises.at(-1)
    expect(add([V, { ...V, minutes: 5 }])).toEqual({ exercise: 'cinta', sets: 2, reps: [1, 1], cardio: V })
    expect(add([{ ...V, minutes: 'x' }])).toEqual({ exercise: 'cinta', sets: 1, reps: [1, 1], cardio: DEFAULT_CARDIO })
    expect(add()).toEqual({ exercise: 'cinta', sets: 1, reps: [1, 1], cardio: DEFAULT_CARDIO })
    // Si ya la tiene otro día, manda lo de ese día.
    expect(applyGymChange(routine({ cardio: { ...V, minutes: 40 } }), 'b', 'cinta', null, isCardio, [V]).days[1].exercises.at(-1)!.cardio!.minutes).toBe(40)
  })
})

describe('panel, cardio: filtro del catálogo', () => {
  it('«Cardio» enseña solo cardio y se cuenta aparte', () => {
    const e = (id: string, x: Partial<Exercise>): Exercise => ({ id, name: id, photo: null, accessory: null, pulleyHeight: null, weightIncrement: 0, media: { type: 'gif', src: null }, ...x })
    const list = [e('press', { muscles: ['pecho'] }), e('cinta', { kind: 'cardio' })]
    expect(filterExercises(list, '', CARDIO_FILTER).map((x) => x.id)).toEqual(['cinta'])
    expect(filterExercises(list, '', 'pecho').map((x) => x.id)).toEqual(['press'])
    expect(muscleCounts(list)).toEqual(new Map([['pecho', 1], ['cardio', 1]]))
  })
})
