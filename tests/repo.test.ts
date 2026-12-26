import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb } from '../src/db/schema'
import { addExtraSet, addTodayExercise, createSession, db, discardSession, dropEmptyRepeat, getHistory, getToday, finishSession, removeExtraSet, removeTodayExercise, reopenSession, sessionExercises, sessionResults, swapTodayExercise, updateSet, useDb } from '../src/db/repo'
import { getExercise, getProfile, getRoutine } from '../src/content'

vi.mock('../src/content', () => import('./fixtures/content'))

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

describe('descartar el entreno de hoy', () => {
  it('borra lo apuntado, deja las series como al empezar y avisa al dashboard', async () => {
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 30, 12, t0)
    await finishSession(a.session.id!, t0 + 1000)
    const b = await getToday(profile, routine, t0 + 7 * DAY)
    const fresh = await db.sets.where('sessionId').equals(b.session.id!).toArray()
    const [first] = await db.sets.where('sessionId').equals(b.session.id!).toArray()
    await db.sets.update(first.id!, { weight: 99, reps: 1 })
    await updateSet(first.id!, { done: true }, t0 + 7 * DAY)
    await db.outbox.clear()

    await discardSession(b.session, routine, t0 + 7 * DAY + 5)

    const after = await db.sets.where('sessionId').equals(b.session.id!).toArray()
    expect(after.every((s) => !s.done)).toBe(true)
    expect(after.length).toBe(fresh.length)
    expect(after.find((s) => s.exerciseId === first.exerciseId && s.setIndex === first.setIndex)).toMatchObject({ weight: fresh[0].weight, reps: fresh[0].reps })
    expect(await db.outbox.get(b.session.id!)).toBeTruthy()
    // Sigue siendo el mismo día y lo de la vez anterior no se toca.
    const c = await getToday(profile, routine, t0 + 7 * DAY + 10)
    expect(c.session.id).toBe(b.session.id)
    const doneA = routine.days[0].exercises.reduce((n, e) => n + e.sets, 0)
    expect(await db.sets.filter((s) => s.done).count()).toBe(doneA)
  })
})

describe('progresión de extremo a extremo', () => {
  it('si la última vez se llegó al tope en todo, hoy las series nacen con el peso subido', async () => {
    const day = routine.days[0]
    const re = day.exercises[0]
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 40, re.reps[1], t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    // Pasar por el resto de días hasta volver al mismo.
    let t = t0
    for (let k = 1; k < routine.days.length; k++) {
      t += DAY
      const s = await getToday(profile, routine, t)
      await finishSession(s.session.id!, t + 1000)
      // Sin series hechas, la sesión se guarda terminada; no afecta a la progresión.
    }
    const again = await getToday(profile, routine, t + DAY)
    expect(again.session.dayId).toBe(day.id)
    const sets = (await db.sets.where('sessionId').equals(again.session.id!).toArray()).filter((s) => s.exerciseId === re.exercise)
    const inc = getExercise(re.exercise)!.weightIncrement
    expect(sets.every((s) => s.weight === 40 + inc && s.reps === re.reps[0])).toBe(true)
  })
})

describe('historial', () => {
  it('ordena del más reciente al más antiguo e ignora series sin marcar', async () => {
    const exId = routine.days[0].exercises[0].exercise
    const s1 = await getToday(profile, routine, t0)
    await doAll(s1.session.id!, 20, 10, t0 + 1000)
    await finishSession(s1.session.id!, t0 + 2000)
    // Volver al día A en otra fecha y marcar solo una serie.
    const { createSession } = await import('../src/db/repo')
    const s2 = await createSession(profile, routine, routine.days[0].id, t0 + 3 * DAY)
    const first = (await db.sets.where('sessionId').equals(s2.id!).toArray()).find((r) => r.exerciseId === exId)!
    await updateSet(first.id!, { weight: 25, reps: 8 })
    await updateSet(first.id!, { done: true }, t0 + 3 * DAY + 1000)

    const hist = await getHistory(profile.id, exId)
    expect(hist.map((h) => h.date)).toEqual([t0 + 3 * DAY, t0])
    expect(hist[0].sets).toEqual([{ weight: 25, reps: 8 }])
    expect(hist[1].sets).toHaveLength(routine.days[0].exercises[0].sets)
  })

  it('cada persona solo ve su historial', async () => {
    const exId = routine.days[0].exercises[0].exercise
    const s = await getToday(profile, routine, t0)
    await doAll(s.session.id!, 20, 10, t0 + 1000)
    expect(await getHistory('padre', exId)).toEqual([])
  })
})

describe('casos raros del día a día', () => {
  it('Terminar sin querer: se puede volver al mismo entreno con lo marcado', async () => {
    const a = await getToday(profile, routine, t0)
    const first = (await db.sets.where('sessionId').equals(a.session.id!).first())!
    await updateSet(first.id!, { done: true }, t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    expect((await getToday(profile, routine, t0 + 3000)).kind).toBe('finished')
    await reopenSession(a.session.id!, t0 + 4000)
    const b = await getToday(profile, routine, t0 + 5000)
    expect(b.kind).toBe('active')
    expect(b.session.id).toBe(a.session.id)
    expect((await db.sets.get(first.id!))!.done).toBe(true)
    expect(await db.outbox.get(a.session.id!)).toBeTruthy()
  })

  it('salir sin marcar nada no avanza la rutina: la próxima vez toca el mismo día', async () => {
    const a = await getToday(profile, routine, t0)
    await discardSession(a.session, routine, t0 + 1000)
    const next = await getToday(profile, routine, t0 + DAY)
    expect(next.session.dayId).toBe(routine.days[0].id)
  })

  it('un entreno que pasa de medianoche sigue abierto', async () => {
    const late = new Date(2026, 11, 1, 23, 30).getTime()
    const a = await getToday(profile, routine, late)
    const first = (await db.sets.where('sessionId').equals(a.session.id!).first())!
    await updateSet(first.id!, { done: true }, late + 60_000)
    const b = await getToday(profile, routine, late + 50 * 60_000)
    expect(b.kind).toBe('active')
    expect(b.session.id).toBe(a.session.id)
  })

  it('si a mitad de entreno llega la rutina nueva del panel, se sigue con el mismo entreno', async () => {
    const a = await getToday(profile, routine, t0)
    const first = (await db.sets.where('sessionId').equals(a.session.id!).first())!
    await updateSet(first.id!, { done: true }, t0 + 1000)
    const fromPanel = { ...structuredClone(routine), id: profile.id }
    const b = await getToday(profile, fromPanel, t0 + 2000)
    expect(b.kind).toBe('active')
    expect(b.session.id).toBe(a.session.id)
    expect((await db.sessions.get(a.session.id!))!.routineId).toBe(profile.id)
  })

  it('con la rutina nueva del panel, al día siguiente sigue por donde iba (no vuelve al primer día)', async () => {
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 20, 10, t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    const fromPanel = { ...structuredClone(routine), id: profile.id }
    const next = await getToday(profile, fromPanel, t0 + DAY)
    expect(next.session.dayId).toBe(routine.days[1].id)
  })

  it('saltarse un ejercicio: la próxima vez propone lo de la última vez que sí se hizo', async () => {
    const day0 = routine.days[0]
    const [ex1, ex2] = day0.exercises.map((e) => e.exercise)
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 30, 9, t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    // Siguiente vuelta al mismo día: solo hacen el 1.º ejercicio.
    const b = await getToday(profile, routine, t0 + DAY)
    await finishSession(b.session.id!, t0 + DAY) // otro día de la rutina, sin nada
    const c = await getToday(profile, routine, t0 + 2 * DAY)
    expect(c.session.dayId).toBe(day0.id)
    for (const s of await db.sets.where('sessionId').equals(c.session.id!).toArray())
      if (s.exerciseId === ex1) await updateSet(s.id!, { done: true }, t0 + 2 * DAY + 1000)
    await finishSession(c.session.id!, t0 + 2 * DAY + 2000)
    const d = await getToday(profile, routine, t0 + 4 * DAY)
    await finishSession(d.session.id!, t0 + 4 * DAY)
    const e = await getToday(profile, routine, t0 + 5 * DAY)
    expect(e.session.dayId).toBe(day0.id)
    const ex2Sets = (await db.sets.where('sessionId').equals(e.session.id!).toArray()).filter((s) => s.exerciseId === ex2)
    expect(ex2Sets.map((s) => [s.weight, s.reps])).toEqual(ex2Sets.map(() => [30, 10]))
  })
})

describe('series de más', () => {
  it('se añade con el peso y las repes de la última, se guarda en el historial y no pasa a la siguiente vez', async () => {
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 30, 9, t0 + 1000)
    const ex = routine.days[0].exercises[0]
    await addExtraSet(a.session.id!, ex.exercise)
    const extra = (await db.sets.where('sessionId').equals(a.session.id!).toArray()).find((s) => s.extra)!
    expect([extra.setIndex, extra.weight, extra.reps, extra.done]).toEqual([ex.sets, 30, 9, false])
    await updateSet(extra.id!, { done: true }, t0 + 1500)
    await finishSession(a.session.id!, t0 + 2000)
    expect((await getHistory(profile.id, ex.exercise))[0].sets).toHaveLength(ex.sets + 1)
    await finishSession((await getToday(profile, routine, t0 + DAY)).session.id!, t0 + DAY)
    const c = await getToday(profile, routine, t0 + 2 * DAY)
    expect((await db.sets.where('sessionId').equals(c.session.id!).toArray()).filter((s) => s.exerciseId === ex.exercise)).toHaveLength(ex.sets)
  })

  it('solo se quitan las de más sin hacer', async () => {
    const a = await getToday(profile, routine, t0)
    const ex = routine.days[0].exercises[0].exercise
    const normal = (await db.sets.where('sessionId').equals(a.session.id!).first())!
    await removeExtraSet(normal.id!)
    expect(await db.sets.get(normal.id!)).toBeTruthy()
    await addExtraSet(a.session.id!, ex)
    const extra = (await db.sets.where('sessionId').equals(a.session.id!).toArray()).find((s) => s.extra)!
    await removeExtraSet(extra.id!)
    expect(await db.sets.get(extra.id!)).toBeUndefined()
  })

  it('tras un mes sin hacer el ejercicio, propone lo mismo que la última vez', async () => {
    const a = await getToday(profile, routine, t0)
    await doAll(a.session.id!, 30, 12, t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    const b = await getToday(profile, routine, t0 + 40 * DAY)
    await finishSession(b.session.id!, t0 + 40 * DAY)
    const c = await getToday(profile, routine, t0 + 41 * DAY)
    expect(c.session.dayId).toBe(routine.days[0].id)
    const rows = (await db.sets.where('sessionId').equals(c.session.id!).toArray()).filter((s) => s.exerciseId === routine.days[0].exercises[0].exercise)
    expect(rows.every((s) => s.weight === 30 && s.reps === 12)).toBe(true)
  })
})

describe('cambiar el entreno en el gimnasio (solo hoy)', () => {
  const ids = async (sid: number) => sessionExercises((await db.sessions.get(sid))!, routine).map((e) => e.exercise)
  const rowsOf = async (sid: number, ex: string) => (await db.sets.where('sessionId').equals(sid).toArray()).filter((r) => r.exerciseId === ex)

  it('cambia un ejercicio por otro con las series y repes que tiene en otro día', async () => {
    const t = await getToday(profile, routine, t0)
    await swapTodayExercise(t.session, routine, 1, 'remo', t0)
    expect(await ids(t.session.id!)).toEqual(['prensa', 'remo'])
    expect(await rowsOf(t.session.id!, 'polea')).toHaveLength(0)
    expect(await rowsOf(t.session.id!, 'remo')).toHaveLength(3)
    expect(await db.outbox.get(t.session.id!)).toBeTruthy()
  })

  it('no deja cambiar un ejercicio que ya tiene series hechas', async () => {
    const t = await getToday(profile, routine, t0)
    const [first] = await rowsOf(t.session.id!, 'polea')
    await updateSet(first.id!, { done: true }, t0)
    await swapTodayExercise(t.session, routine, 1, 'remo', t0)
    expect(await ids(t.session.id!)).toEqual(['prensa', 'polea'])
  })

  it('añadir uno: cuenta en el resumen, la próxima vez parte de lo que hizo y la rutina no cambia', async () => {
    const a = await getToday(profile, routine, t0)
    await addTodayExercise(a.session, routine, 0, 'remo', t0)
    expect(await ids(a.session.id!)).toEqual(['prensa', 'remo', 'polea'])
    await doAll(a.session.id!, 30, 12, t0 + 1000)
    await finishSession(a.session.id!, t0 + 2000)
    expect((await sessionResults((await db.sessions.get(a.session.id!))!)).map((r) => r.exerciseId)).toEqual(['prensa', 'remo', 'polea'])

    // Día B tiene remo en la rutina: parte de lo hecho (2.ª serie con 12 ≥ 10 → sube 2,5).
    const b = await getToday(profile, routine, t0 + DAY)
    expect(b.session.dayId).toBe('B')
    expect((await rowsOf(b.session.id!, 'remo'))[0].weight).toBe(32.5)
    await doAll(b.session.id!, 30, 9, t0 + DAY + 1000)
    await finishSession(b.session.id!, t0 + DAY + 2000)

    // El siguiente día A vuelve a ser el de la rutina.
    const c = await getToday(profile, routine, t0 + 2 * DAY)
    expect(c.session.dayId).toBe('A')
    expect(await ids(c.session.id!)).toEqual(['prensa', 'polea'])
  })

  it('quitar de hoy lo añadido y descartar vuelven a la rutina', async () => {
    const t = await getToday(profile, routine, t0)
    await addTodayExercise(t.session, routine, 1, 'remo', t0)
    await removeTodayExercise(t.session, routine, 2, t0)
    expect(await ids(t.session.id!)).toEqual(['prensa', 'polea'])
    expect((await db.sessions.get(t.session.id!))!.exercises).toBeUndefined()

    await swapTodayExercise(t.session, routine, 0, 'remo', t0)
    await discardSession((await db.sessions.get(t.session.id!))!, routine, t0)
    expect(await ids(t.session.id!)).toEqual(['prensa', 'polea'])
    expect(await rowsOf(t.session.id!, 'remo')).toHaveLength(0)
  })

  it('al volver a abrir la app sigue con la lista cambiada', async () => {
    const a = await getToday(profile, routine, t0)
    await swapTodayExercise(a.session, routine, 1, 'remo', t0)
    const again = await getToday(profile, routine, t0 + 3600_000)
    expect(again.session.id).toBe(a.session.id)
    expect(await ids(again.session.id!)).toEqual(['prensa', 'remo'])
    expect(await rowsOf(again.session.id!, 'polea')).toHaveLength(0)
  })
})

describe('horarios raros', () => {
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
  const markOne = async (sessionId: number, when: number) => {
    const [row] = await db.sets.where('sessionId').equals(sessionId).toArray()
    await updateSet(row.id!, { done: true }, when)
  }

  it('las 5 h cuentan desde la última serie, no desde que se abrió la app', async () => {
    const a = await getToday(profile, routine, at(10, 17))
    await markOne(a.session.id!, at(10, 23, 54))
    expect((await getToday(profile, routine, at(11, 0, 6))).session.id).toBe(a.session.id)
    expect((await getToday(profile, routine, at(11, 9))).session.id).not.toBe(a.session.id)
  })

  it('terminar pasada la medianoche no gasta el día siguiente', async () => {
    const a = await getToday(profile, routine, at(10, 22))
    await markOne(a.session.id!, at(10, 23))
    await finishSession(a.session.id!, at(11, 0, 6))
    expect((await getToday(profile, routine, at(11, 0, 10))).kind).toBe('finished')
    expect((await getToday(profile, routine, at(11, 19))).kind).toBe('active')
  })

  it('un entreno con fecha futura (reloj adelantado) no tapa el de hoy', async () => {
    const f = await getToday(profile, routine, at(13, 18))
    await markOne(f.session.id!, at(13, 18, 5))
    await finishSession(f.session.id!, at(13, 19))
    const a = await getToday(profile, routine, at(10, 18))
    await markOne(a.session.id!, at(10, 18, 5))
    expect((await getToday(profile, routine, at(10, 18, 10))).session.id).toBe(a.session.id)
    await finishSession(a.session.id!, at(10, 19))
    expect(await getToday(profile, routine, at(10, 19, 1))).toMatchObject({ kind: 'finished', session: { id: a.session.id } })
  })

  it('«otra vez hoy» sin querer se puede deshacer si no se ha hecho nada', async () => {
    const a = await getToday(profile, routine, at(10, 18))
    await markOne(a.session.id!, at(10, 18, 5))
    expect(await dropEmptyRepeat(a.session, at(10, 18, 6))).toBe(false)
    await finishSession(a.session.id!, at(10, 19))
    const b = await createSession(profile, routine, routine.days[1].id, at(10, 19, 5))
    expect(await dropEmptyRepeat(b, at(10, 19, 6))).toBe(true)
    expect(await getToday(profile, routine, at(10, 19, 7))).toMatchObject({ kind: 'finished', session: { id: a.session.id } })
  })
})
