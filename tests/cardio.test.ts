import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProfile, getRoutine } from '../src/content'
import { exportBackup, parseBackup, restoreBackup } from '../src/db/backup'
import { addExtraSet, addTodayExercise, createSession, db, finishSession, getHistory, sessionResults, updateSet, useDb } from '../src/db/repo'
import { openDb, type SessionRow } from '../src/db/schema'
import { cardioOf, DEFAULT_CARDIO, fmtCardio, planCardio } from '../src/logic/cardio'
import { routineWarnings, validateContent, type Exercise, type Routine } from '../src/logic/contentSchema'
import { applyEdit } from '../src/logic/remoteContent'
import { cheer, sessionReport } from '../src/logic/wins'
import { buildSessionDoc } from '../src/sync/sync'

vi.mock('../src/content', () => import('./fixtures/content'))

const profile = getProfile('madre')!
const routine = getRoutine(profile.routine)!
const DAY = 86_400_000
const t0 = new Date(2026, 11, 1, 10).getTime()
let n = 0
beforeEach(() => useDb(openDb(`cardio-${++n}-${Date.now()}`)))

const rowsOf = async (s: SessionRow) => (await db.sets.where('sessionId').equals(s.id!).toArray()).filter((r) => r.exerciseId === 'cinta')
async function treadmill(at: number, v?: { minutes: number; speed: number; incline: number }) {
  const s = await createSession(profile, routine, 'A', at)
  await addTodayExercise(s, routine, 0, 'cinta', at)
  const fresh = (await db.sessions.get(s.id!))!
  if (v) {
    const [r] = await rowsOf(fresh)
    await updateSet(r.id!, v)
    await updateSet(r.id!, { done: true }, at + 1000)
  }
  return fresh
}
const V = { minutes: 30, speed: 5.5, incline: 2 }

describe('cinta: lógica', () => {
  it('propone lo mismo que la última vez, tramo a tramo', () => {
    const last = [{ setIndex: 0, done: true, ...V }, { setIndex: 1, done: true, minutes: 5, speed: 4, incline: 0 }]
    expect(planCardio(3, undefined, last)).toEqual({ firstTime: false, sets: [V, { minutes: 5, speed: 4, incline: 0 }, { minutes: 5, speed: 4, incline: 0 }] })
    expect(planCardio(1, undefined, null).sets).toEqual([DEFAULT_CARDIO])
    expect(planCardio(1, V, [{ setIndex: 0, done: false, ...DEFAULT_CARDIO }]).sets).toEqual([V])
  })
  it('descarta datos que no valen, vengan como vengan', () => {
    for (const bad of [null, 'x', {}, { ...V, minutes: '30' }, { ...V, speed: NaN }, { ...V, incline: Infinity }, { ...V, incline: -1 }, { ...V, minutes: { toString: 1 } }]) expect(cardioOf(bad)).toBeNull()
    expect(cardioOf({ ...V, weight: 0 })).toEqual(V)
  })
  it('se lee en español', () => {
    expect(fmtCardio(V).replace(/\u00a0/g, ' ')).toBe('30 min · 5,5 km/h · 2 %')
  })
  it('valida el tipo y el punto de partida, y no avisa de repes', () => {
    const ex: Exercise = { id: 'cinta', kind: 'cardio', name: 'Cinta', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 0, media: { type: 'gif', src: null } }
    const ro = (cardio?: unknown): Routine => ({ id: 'r', name: 'R', days: [{ id: 'a', name: 'A', exercises: [{ exercise: 'cinta', sets: 1, reps: [1, 1], ...(cardio ? { cardio: cardio as never } : {}) }] }] })
    const check = (e: Exercise, r: Routine) => validateContent({ exercises: [e] }, { profiles: [{ id: 'p', name: 'P', routine: 'r' }], routines: [r] }, () => true)
    expect(check(ex, ro(V))).toEqual([])
    expect(check(ex, ro({ ...V, speed: 99 })).join()).toMatch(/no son válidas/)
    expect(check({ ...ex, weightIncrement: 2.5 }, ro()).join()).toMatch(/no lleva peso/)
    expect(check({ ...ex, kind: 'otro' as never }, ro()).join()).toMatch(/"kind"/)
    expect(routineWarnings(ro(), undefined, () => true)).toEqual([])
    expect(applyEdit(ex, { weightIncrement: 5 }).weightIncrement).toBe(0)
  })
})

describe('cinta: en el entreno', () => {
  it('añadida en el gimnasio es un solo tramo con el punto de partida, y la próxima vez sale lo que hizo', async () => {
    const a = await treadmill(t0, V)
    expect(await rowsOf(a)).toHaveLength(1)
    expect((await rowsOf(a))[0]).toMatchObject({ weight: 0, reps: 0, ...V })
    await finishSession(a.id!, t0 + 2000)
    const b = await treadmill(t0 + DAY)
    expect((await rowsOf(b))[0]).toMatchObject({ ...V, done: false })
    // También tras más de un mes.
    const c = await treadmill(t0 + 60 * DAY)
    expect((await rowsOf(c))[0]).toMatchObject(V)
  })
  it('otro tramo copia el anterior y el historial lo guarda', async () => {
    const a = await treadmill(t0, V)
    await addExtraSet(a.id!, 'cinta')
    expect((await rowsOf(a))[1]).toMatchObject({ ...V, setIndex: 1, done: false })
    expect((await getHistory('madre', 'cinta'))[0].sets).toEqual([{ weight: 0, reps: 0, ...V }])
  })
  it('otro tramo sale como ese mismo tramo la vez anterior', async () => {
    const a = await treadmill(t0, V)
    await addExtraSet(a.id!, 'cinta')
    const fast = { minutes: 5, speed: 6.5, incline: 0 }
    const extra = (await rowsOf(a))[1]
    await updateSet(extra.id!, { ...fast, done: true }, t0 + 1500)
    const b = await treadmill(t0 + DAY)
    await Promise.all([addExtraSet(b.id!, 'cinta'), addExtraSet(b.id!, 'cinta')])
    const rows = await rowsOf(b)
    expect(rows.map((r) => r.setIndex)).toEqual([0, 1, 2])
    expect(rows[1]).toMatchObject({ ...fast, done: false })
  })
  it('se envía al panel, y las series de fuerza no llevan claves undefined (Firestore rechazaría el entreno)', async () => {
    const a = await treadmill(t0, V)
    const { doc } = (await buildSessionDoc(a.id!, 't'))!
    expect(doc.sets.find((x) => x.exerciseId === 'cinta')).toMatchObject(V)
    for (const s of doc.sets) expect(Object.values(s)).not.toContain(undefined)
    expect(Object.keys(doc.sets.find((x) => x.exerciseId === 'prensa')!)).not.toContain('minutes')
  })
  it('va en la copia de seguridad, y una copia con datos de cinta rotos se rechaza', async () => {
    const a = await treadmill(t0, V)
    const text = JSON.stringify(await exportBackup())
    await restoreBackup(parseBackup(text))
    expect((await rowsOf(a))[0]).toMatchObject(V)
    expect(() => parseBackup(text.replace('"speed":5.5', '"speed":"rápido"'))).toThrow(/cinta/)
  })
})

describe('cinta: pantalla final', () => {
  it('no cuenta como series, repes ni kilos, y suma sus minutos', async () => {
    const a = await treadmill(t0, V)
    const r = sessionReport(await sessionResults(a))
    expect(r).toMatchObject({ sets: 0, reps: 0, volume: 0, exercises: 0, compared: 0, cardioMinutes: 30 })
    expect(r.wins).toEqual([{ kind: 'first', exerciseId: 'cinta' }])
    expect(cheer(r, 0).title).toBe('Cardio hecho')
  })
  it('dice los minutos de más y no estropea el «Día de récords»', async () => {
    const plan = { sets: 1, reps: [6, 10] as [number, number], weightIncrement: 2.5 }
    const s = (weight: number) => [{ setIndex: 0, weight, reps: 8, done: true }]
    const c = (minutes: number) => [{ setIndex: 0, weight: 0, reps: 0, done: true, ...V, minutes }]
    const r = sessionReport([
      { exerciseId: 'prensa', plan, today: s(30), previous: s(20) },
      { exerciseId: 'cinta', cardio: true, plan, today: c(30), previous: c(25) },
    ])
    expect(r.wins).toContainEqual({ kind: 'cardioMinutes', exerciseId: 'cinta', extra: 5 })
    expect(cheer(r, 0).title).toBe('Día de récords')
    // Fuerza igual o nueva, pero más minutos de cinta: también es ir a más.
    for (const previous of [s(30), null]) {
      const q = sessionReport([
        { exerciseId: 'prensa', plan, today: s(30), previous },
        { exerciseId: 'cinta', cardio: true, plan, today: c(30), previous: c(25) },
      ])
      expect(cheer(q, 0).title).toBe('Vas a más')
    }
    // Todo lo de fuerza es nuevo y la cinta, igual que siempre: no es su primer entreno.
    const same = sessionReport([
      { exerciseId: 'prensa', plan, today: s(30), previous: null },
      { exerciseId: 'cinta', cardio: true, plan, today: c(25), previous: c(25) },
    ])
    expect(cheer(same, 0).title).not.toBe('Primer entreno apuntado')
  })
})
