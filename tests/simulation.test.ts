/**
 * Simulación de semanas de uso real, con todo lo que puede hacer alguien poco ducho con el móvil:
 * saltarse series y ejercicios, hacer series de más, bajar el peso, terminar sin querer y volver,
 * descartar el entreno, salir sin marcar nada, pasar de medianoche o dejarlo un mes.
 *
 * En cada entreno se comprueba que la app propone exactamente lo que dicen las reglas, calculado
 * aparte a partir de lo que de verdad se marcó (un "modelo" independiente de la base de datos).
 */
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getExercise, getProfile, getRoutine } from '../src/content'
import { addExtraSet, db, discardSession, finishSession, getHistory, getToday, removeExtraSet, reopenSession, updateSet, useDb } from '../src/db/repo'
import { openDb } from '../src/db/schema'
import { planSets, type LoggedSet } from '../src/logic/progression'
import { nextDayId } from '../src/logic/schedule'

vi.mock('../src/content', () => import('./fixtures/content'))

const DAY = 86_400_000
const profile = getProfile('madre')!
const routine = getRoutine(profile.routine)!

let n = 0
beforeEach(() => useDb(openDb(`sim-${++n}-${Date.now()}`)))

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

interface Logged {
  at: number
  sets: LoggedSet[]
}

/** Lo que el modelo espera ver prerrellenado en un ejercicio hoy. */
function expectedPlan(dayId: string, exerciseId: string, last: Logged | undefined, today: number) {
  const re = routine.days.find((d) => d.id === dayId)!.exercises.find((e) => e.exercise === exerciseId)!
  return planSets(
    { sets: re.sets, reps: re.reps, weightIncrement: getExercise(exerciseId)!.weightIncrement, startWeight: re.startWeight, progressAt: re.progressAt, daysSinceLast: last ? (today - last.at) / DAY : undefined },
    last?.sets ?? null,
  )
}

async function setsOf(sessionId: number) {
  return (await db.sets.where('sessionId').equals(sessionId).toArray()).sort((a, b) => a.exerciseId.localeCompare(b.exerciseId) || a.setIndex - b.setIndex)
}

describe('simulación de 12 semanas', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    it(`semilla ${seed}: lo propuesto siempre sigue las reglas y la rutina avanza solo con entrenos de verdad`, async () => {
      const rand = rng(seed)
      const model = new Map<string, Logged>() // último entreno real de cada ejercicio
      let lastRealDay: string | null = null
      let t = new Date(2026, 0, 5, 18).getTime()
      let checkedSessions = 0

      for (let visit = 0; visit < 40; visit++) {
        // Entre 1 y 4 días; de vez en cuando, un mes sin ir.
        t += (visit === 20 ? 35 : 1 + Math.floor(rand() * 4)) * DAY + Math.floor(rand() * 3) * 3600_000
        const today = await getToday(profile, routine, t)
        expect(today.kind).toBe('active')
        const s = today.session
        expect(s.dayId).toBe(nextDayId(routine, lastRealDay))

        // 1) Lo prerrellenado coincide con las reglas, serie a serie.
        const day = routine.days.find((d) => d.id === s.dayId)!
        const rows = await setsOf(s.id!)
        for (const re of day.exercises) {
          const plan = expectedPlan(s.dayId, re.exercise, model.get(re.exercise), s.startedAt)
          const mine = rows.filter((r) => r.exerciseId === re.exercise)
          expect(mine.map((r) => [r.weight, r.reps]), `${re.exercise} el día ${visit}`).toEqual(plan.sets.map((p) => [p.weight, p.reps]))
        }
        checkedSessions++

        // 2) Lo que hace hoy (con sus despistes).
        const roll = rand()
        if (roll < 0.08) {
          // Sale sin marcar nada → no cuenta.
          await discardSession(s, routine, t + 60_000)
          continue
        }
        const done: Record<string, LoggedSet[]> = {}
        let clock = t + 5 * 60_000
        for (const re of day.exercises) {
          if (rand() < 0.1) continue // se salta el ejercicio
          if (rand() < 0.15) await addExtraSet(s.id!, re.exercise)
          let mine = (await setsOf(s.id!)).filter((r) => r.exerciseId === re.exercise)
          const extra = mine.find((r) => r.extra)
          if (extra && rand() < 0.3) {
            await removeExtraSet(extra.id!)
            mine = mine.filter((r) => r !== extra)
          }
          for (const r of mine) {
            if (r.setIndex === re.sets - 1 && rand() < 0.25) continue // se salta la última serie
            const weight = rand() < 0.1 ? Math.max(0, r.weight - getExercise(re.exercise)!.weightIncrement) : r.weight
            const reps = Math.max(1, r.reps + Math.floor(rand() * 4) - 1)
            await db.sets.update(r.id!, { weight, reps })
            clock += 2 * 60_000
            await updateSet(r.id!, { done: true }, clock)
            ;(done[re.exercise] ??= []).push({ setIndex: r.setIndex, weight, reps, done: true })
          }
        }
        if (Object.keys(done).length === 0) {
          await discardSession(s, routine, clock)
          continue
        }
        await finishSession(s.id!, clock + 60_000)
        if (rand() < 0.15) {
          // Terminó sin querer: vuelve, marca algo más (o nada) y termina otra vez.
          await reopenSession(s.id!, clock + 120_000)
          const again = await getToday(profile, routine, clock + 180_000)
          expect(again.session.id).toBe(s.id)
          await finishSession(s.id!, clock + 240_000)
        }
        // El modelo guarda lo marcado de cada ejercicio y la hora de su última serie.
        for (const ex of Object.keys(done)) {
          const rowsEx = (await setsOf(s.id!)).filter((r) => r.exerciseId === ex && r.done)
          model.set(ex, { at: Math.max(...rowsEx.map((r) => r.doneAt!)), sets: rowsEx.map((r) => ({ setIndex: r.setIndex, weight: r.weight, reps: r.reps, done: true })) })
        }
        lastRealDay = s.dayId
      }

      expect(checkedSessions).toBeGreaterThan(30)
      // 3) El historial tiene exactamente los entrenos con algo marcado de cada ejercicio.
      for (const ex of ['prensa', 'polea', 'remo']) {
        const h = await getHistory(profile.id, ex)
        expect(h.every((e) => e.sets.length > 0)).toBe(true)
        if (model.has(ex)) expect(h[0].sets.map((x) => [x.weight, x.reps])).toEqual(model.get(ex)!.sets.map((x) => [x.weight, x.reps]))
      }
      // 4) Ningún entreno terminado está vacío.
      for (const sess of await db.sessions.toArray()) {
        if (sess.finishedAt === null) continue
        expect((await db.sets.where('sessionId').equals(sess.id!).toArray()).some((r) => r.done)).toBe(true)
      }
    })
  }
})

describe('semana a semana: lo básico', () => {
  it('2.ª serie con 10 o más → la siguiente vez sube; si no, una repe más; tras un mes, lo mismo', async () => {
    const t0 = new Date(2026, 0, 5, 18).getTime()
    const mark = async (sessionId: number, ex: string, reps: number[], at: number) => {
      const rows = (await setsOf(sessionId)).filter((r) => r.exerciseId === ex)
      for (const [i, r] of rows.entries()) {
        if (reps[i] === undefined) continue
        await db.sets.update(r.id!, { reps: reps[i] })
        await updateSet(r.id!, { done: true }, at + i)
      }
    }
    const remo = async (sessionId: number) => (await setsOf(sessionId)).filter((r) => r.exerciseId === 'remo').map((r) => [r.weight, r.reps])

    // Semana 1: día A y día B (remo empieza en 0 kg: le ponen 30).
    let a = await getToday(profile, routine, t0)
    await mark(a.session.id!, 'prensa', [10, 10, 10], t0)
    await finishSession(a.session.id!, t0 + 3600_000)
    let b = await getToday(profile, routine, t0 + 2 * DAY)
    for (const r of (await setsOf(b.session.id!)).filter((x) => x.exerciseId === 'remo')) await db.sets.update(r.id!, { weight: 30 })
    await mark(b.session.id!, 'remo', [9, 8, 7], t0 + 2 * DAY)
    await finishSession(b.session.id!, t0 + 2 * DAY + 3600_000)

    // Semana 2: remo 30×8 en la 2.ª → mismo peso y una repe más en cada serie.
    a = await getToday(profile, routine, t0 + 7 * DAY)
    await mark(a.session.id!, 'prensa', [10, 10, 10], t0 + 7 * DAY)
    await finishSession(a.session.id!, t0 + 7 * DAY + 3600_000)
    b = await getToday(profile, routine, t0 + 9 * DAY)
    expect(await remo(b.session.id!)).toEqual([[30, 10], [30, 9], [30, 8]])
    await mark(b.session.id!, 'remo', [11, 10, 8], t0 + 9 * DAY)
    await finishSession(b.session.id!, t0 + 9 * DAY + 3600_000)

    // Semana 3: 2.ª serie con 10 → sube 2,5 kg y vuelve al mínimo (8).
    a = await getToday(profile, routine, t0 + 14 * DAY)
    await mark(a.session.id!, 'prensa', [10], t0 + 14 * DAY)
    await finishSession(a.session.id!, t0 + 14 * DAY + 3600_000)
    b = await getToday(profile, routine, t0 + 16 * DAY)
    expect(await remo(b.session.id!)).toEqual([[32.5, 8], [32.5, 8], [32.5, 8]])
    await mark(b.session.id!, 'remo', [9, 8, 8], t0 + 16 * DAY)
    await finishSession(b.session.id!, t0 + 16 * DAY + 3600_000)

    // Un mes y pico después: lo mismo que la última vez, sin subir ni pedir más.
    a = await getToday(profile, routine, t0 + 50 * DAY)
    await mark(a.session.id!, 'prensa', [10], t0 + 50 * DAY)
    await finishSession(a.session.id!, t0 + 50 * DAY + 3600_000)
    b = await getToday(profile, routine, t0 + 52 * DAY)
    expect(await remo(b.session.id!)).toEqual([[32.5, 9], [32.5, 8], [32.5, 8]])
  })
})
