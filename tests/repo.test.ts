import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { openDb } from '../src/db/schema'
import { db, getHistory, getToday, finishSession, updateSet, useDb } from '../src/db/repo'
import { getProfile, getRoutine } from '../src/content'

const profile = getProfile('madre')!
const routine = getRoutine(profile.routine)!
const DAY = 86_400_000
const t0 = new Date(2026, 11, 1, 10).getTime()

let n = 0
beforeEach(() => useDb(openDb(`repo-${++n}-${Date.now()}`)))

async function doAll(sessionId: number, weight: number, reps: number, at: number) {
  for (const s of await db.sets.where('sessionId').equals(sessionId).toArray()) {
    await db.sets.update(s.id!, { weight, reps })
    await updateSet(s.id!, { done: true }, at)
  }
}

describe('entrenamiento de hoy', () => {
  it('crea el primer día con todas sus series prerrellenadas', async () => {
    const t = await getToday(profile, routine, t0)
    expect(t.kind).toBe('active')
    expect(t.session.dayId).toBe(routine.days[0].id)
    const expected = routine.days[0].exercises.reduce((a, e) => a + e.sets, 0)
    expect(await db.sets.where('sessionId').equals(t.session.id!).count()).toBe(expected)
  })

  it('al volver a abrir el mismo día, continúa la misma sesión', async () => {
    const a = await getToday(profile, routine, t0)
    const b = await getToday(profile, routine, t0 + 3600_000)
    expect(b.session.id).toBe(a.session.id)
  })

  it('tras terminar, ese día enseña "hecho" y al siguiente toca el día siguiente', async () => {
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 20, 12, t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    expect((await getToday(profile, routine, t0 + 5000)).kind).toBe('finished')
    const next = await getToday(profile, routine, t0 + DAY)
    expect(next.kind).toBe('active')
    expect(next.session.dayId).toBe(routine.days[1].id)
  })

  it('una sesión sin terminar de otro día se cierra si tiene algo hecho', async () => {
    const a = await getToday(profile, routine, t0)
    const first = (await db.sets.where('sessionId').equals(a.session.id!).first())!
    await updateSet(first.id!, { done: true }, t0 + 1000)
    const next = await getToday(profile, routine, t0 + DAY)
    expect(next.session.id).not.toBe(a.session.id)
    expect((await db.sessions.get(a.session.id!))!.finishedAt).toBe(t0 + 1000)
    expect(next.session.dayId).toBe(routine.days[1].id)
  })

  it('una sesión vacía de otro día se descarta y se repite ese día', async () => {
    const a = await getToday(profile, routine, t0)
    const next = await getToday(profile, routine, t0 + DAY)
    expect(await db.sessions.get(a.session.id!)).toBeUndefined()
    expect(next.session.dayId).toBe(routine.days[0].id)
  })

  it('prerrellena con lo de la última vez y guarda el historial', async () => {
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 30, 10, t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    const exId = routine.days[0].exercises[0].exercise
    const hist = await getHistory(profile.id, exId)
    expect(hist).toHaveLength(1)
    expect(hist[0].sets[0]).toEqual({ weight: 30, reps: 10 })
  })
})
