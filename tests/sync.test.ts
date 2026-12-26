import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb } from '../src/db/schema'
import { db, getToday, finishSession, updateSet, useDb, setSetting, getSetting, requeueProfile } from '../src/db/repo'
import { getExercise, getProfile, getRemoteContent, routineFor, setRemoteContent } from '../src/content'
import { flushOutbox, loadCachedRemote, refreshRemote } from '../src/sync/sync'
import type { RemoteRaw, SessionDoc, SyncTransport } from '../src/sync/types'
import type { Routine } from '../src/logic/contentSchema'

vi.mock('../src/content', () => import('./fixtures/content'))

const profile = getProfile('madre')!
const t0 = new Date(2026, 11, 1, 10).getTime()
let n = 0

function fakeTransport(remote: Partial<RemoteRaw> = {}) {
  const pushed = new Map<string, SessionDoc>()
  let fail = false
  const t: SyncTransport & { pushed: typeof pushed; setFail(v: boolean): void; remote: Partial<RemoteRaw> } = {
    pushed,
    remote,
    setFail: (v) => (fail = v),
    async pushSession(_token, key, doc) {
      if (fail) throw new Error('sin red')
      pushed.set(key, structuredClone(doc))
    },
    async fetchRemote(profileId) {
      if (fail) throw new Error('sin red')
      return { plans: { [profileId]: t.remote.plans?.[profileId] ?? null }, edits: t.remote.edits ?? {} }
    },
  }
  return t
}

const plan = (routine: Routine, updatedAt = 1) => ({ routine, updatedAt })
const remoteRoutine: Routine = {
  id: 'madre',
  name: 'Rutina del dashboard',
  days: [
    { id: 'empuje', name: 'Empuje', exercises: [{ exercise: 'polea', sets: 2, reps: [8, 10] }] },
    { id: 'pierna', name: 'Pierna', exercises: [{ exercise: 'prensa', sets: 4, reps: [10, 12], progressAt: 12 }] },
  ],
}

beforeEach(() => {
  useDb(openDb(`sync-${++n}-${Date.now()}`))
  setRemoteContent(null)
})

async function markFirst(sessionId: number, at = t0) {
  const s = (await db.sets.where('sessionId').equals(sessionId).sortBy('id'))[0]
  await updateSet(s.id!, { done: true }, at)
  return s
}

describe('envío de entrenos al dashboard', () => {
  it('marcar una serie pone el entreno en cola, y tocar +/− no', async () => {
    const t = await getToday(profile, routineFor(profile)!, t0)
    const s = (await db.sets.where('sessionId').equals(t.session.id!).toArray())[0]
    await updateSet(s.id!, { weight: 25 })
    expect(await db.outbox.count()).toBe(0)
    await updateSet(s.id!, { done: true }, t0)
    expect(await db.outbox.count()).toBe(1)
  })

  it('envía el entreno con un id estable y vacía la cola; reenviar no duplica', async () => {
    const t = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(t.session.id!)
    const tr = fakeTransport()
    expect(await flushOutbox(tr, 'tok', 'madre', '1.0')).toEqual({ sent: 1, failed: false, dropped: 0 })
    expect(await db.outbox.count()).toBe(0)
    const key = `madre-${t0}`
    const doc = tr.pushed.get(key)!
    expect(doc.profileId).toBe('madre')
    expect(doc.dayName).toBe('Día A')
    expect(doc.sets.filter((x) => x.done)).toHaveLength(1)
    expect(doc.sets[0].exerciseName).toBeTruthy()

    await finishSession(t.session.id!, t0 + 60_000)
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    expect(tr.pushed.size).toBe(1)
    expect(tr.pushed.get(key)!.finishedAt).toBe(t0 + 60_000)
  })

  it('desmarcar una serie también se envía', async () => {
    const t = await getToday(profile, routineFor(profile)!, t0)
    const s = await markFirst(t.session.id!)
    const tr = fakeTransport()
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    await markFirst(t.session.id!) // otra
    await updateSet(s.id!, { done: false })
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    const doc = tr.pushed.get(`madre-${t0}`)!
    expect(doc.sets.find((x) => x.exerciseId === s.exerciseId && x.setIndex === s.setIndex)!.done).toBe(false)
  })

  it('sin red: no pierde nada y lo envía al volver', async () => {
    const t = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(t.session.id!)
    const tr = fakeTransport()
    tr.setFail(true)
    expect((await flushOutbox(tr, 'tok', 'madre', '1.0')).failed).toBe(true)
    expect(await db.outbox.count()).toBe(1)
    tr.setFail(false)
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    expect(await db.outbox.count()).toBe(0)
    expect(tr.pushed.size).toBe(1)
  })

  it('si cambia mientras se envía, se queda en la cola para el siguiente envío', async () => {
    const t = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(t.session.id!)
    const tr = fakeTransport()
    const original = tr.pushSession
    tr.pushSession = async (...a) => {
      await original(...a)
      await db.outbox.put({ sessionId: t.session.id!, queuedAt: Date.now() + 999 })
    }
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    expect(await db.outbox.count()).toBe(1)
  })

  it('desmarcar la única serie hecha también llega (el entreno queda vacío)', async () => {
    const t = await getToday(profile, routineFor(profile)!, t0)
    const s = await markFirst(t.session.id!)
    const tr = fakeTransport()
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    await updateSet(s.id!, { done: false })
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    expect(tr.pushed.get(`madre-${t0}`)!.sets.some((x) => x.done)).toBe(false)
  })

  it('móvil compartido: lo de otra persona se queda en local y no bloquea lo suyo', async () => {
    const padre = getProfile('padre')!
    const a = await getToday(padre, routineFor(padre)!, t0) // primero en la cola
    await markFirst(a.session.id!)
    const b = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(b.session.id!)
    const tr = fakeTransport()
    const r = await flushOutbox(tr, 'tok', 'madre', '1.0')
    expect(r).toMatchObject({ failed: false, dropped: 1, sent: 1 })
    expect([...tr.pushed.keys()]).toEqual([`madre-${t0}`])
    expect(await db.outbox.count()).toBe(0)
  })

  it('un rechazo del servidor descarta ese entreno y sigue con los demás', async () => {
    const a = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(a.session.id!)
    await finishSession(a.session.id!, t0 + 1000)
    const b = await getToday(profile, routineFor(profile)!, t0 + 86_400_000)
    await markFirst(b.session.id!, t0 + 86_400_000)
    const tr = fakeTransport()
    const original = tr.pushSession
    tr.pushSession = async (token, key, doc) => {
      if (doc.startedAt === t0) throw Object.assign(new Error('no'), { code: 'permission-denied' })
      return original(token, key, doc)
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const r = await flushOutbox(tr, 'tok', 'madre', '1.0')
    expect(r).toMatchObject({ failed: false, dropped: 1, sent: 1 })
    expect(tr.pushed.has(`madre-${t0 + 86_400_000}`)).toBe(true)
    expect(await db.outbox.count()).toBe(0)
  })

  it('con un código nuevo se envía lo que se rechazó con el viejo', async () => {
    const a = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(a.session.id!)
    const t = fakeTransport()
    const denied: SyncTransport = { ...t, pushSession: () => Promise.reject(Object.assign(new Error('no'), { code: 'permission-denied' })) }
    expect(await flushOutbox(denied, 'viejo', profile.id, 'v')).toMatchObject({ dropped: 1 })
    expect(await flushOutbox(t, 'nuevo', profile.id, 'v')).toMatchObject({ sent: 0 })
    await requeueProfile(profile.id)
    expect(await flushOutbox(t, 'nuevo', profile.id, 'v')).toMatchObject({ sent: 1 })
    expect(t.pushed.size).toBe(1)
  })

  it('un error pasajero (sin servicio) no descarta nada', async () => {
    const t = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(t.session.id!)
    const tr = fakeTransport()
    tr.pushSession = async () => {
      throw Object.assign(new Error('x'), { code: 'unavailable' })
    }
    expect((await flushOutbox(tr, 'tok', 'madre', '1.0')).failed).toBe(true)
    expect(await db.outbox.count()).toBe(1)
  })

  it('un entreno que ya no existe sale de la cola sin enviar nada', async () => {
    await db.outbox.put({ sessionId: 999, queuedAt: 1 })
    const tr = fakeTransport()
    await flushOutbox(tr, 'tok', 'madre', '1.0')
    expect(tr.pushed.size).toBe(0)
    expect(await db.outbox.count()).toBe(0)
  })
})

describe('rutina desde el dashboard', () => {
  it('sin nada en el dashboard se usa la empaquetada', async () => {
    expect(await refreshRemote(fakeTransport(), 'madre')).toBe('updated')
    expect(routineFor(profile)!.id).toBe('r')
  })

  it('una rutina válida se aplica, se guarda y sirve sin conexión', async () => {
    const tr = fakeTransport({ plans: { madre: plan(remoteRoutine) } })
    expect(await refreshRemote(tr, 'madre')).toBe('updated')
    expect(routineFor(profile)!.name).toBe('Rutina del dashboard')
    expect(await refreshRemote(tr, 'madre')).toBe('same')

    setRemoteContent(null) // "reinicio" de la app
    await loadCachedRemote()
    expect(routineFor(profile)!.name).toBe('Rutina del dashboard')
  })

  it('sin red no cambia nada', async () => {
    const tr = fakeTransport({ plans: { madre: plan(remoteRoutine) } })
    await refreshRemote(tr, 'madre')
    tr.setFail(true)
    expect(await refreshRemote(tr, 'madre')).toBe('failed')
    expect(routineFor(profile)!.name).toBe('Rutina del dashboard')
  })

  it('una rutina mal escrita no sustituye a la última buena', async () => {
    const tr = fakeTransport({ plans: { madre: plan(remoteRoutine) } })
    await refreshRemote(tr, 'madre')
    const broken = { ...remoteRoutine, days: [{ id: 'x', name: 'X', exercises: [{ exercise: 'no-existe', sets: 3, reps: [8, 12] }] }] }
    tr.remote.plans = { madre: plan(broken as Routine, 2) }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await refreshRemote(tr, 'madre')
    expect(routineFor(profile)!.days[0].id).toBe('empuje')
    expect((await getSetting<RemoteRaw>('remoteContent'))!.plans.madre).toMatchObject({ updatedAt: 1 })
  })

  it('una rutina mal escrita sin una buena anterior → la empaquetada', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await refreshRemote(fakeTransport({ plans: { madre: { routine: { id: 'madre', days: 'no' }, updatedAt: 1 } } }), 'madre')
    expect(routineFor(profile)!.id).toBe('r')
  })

  it('si borras la rutina en el dashboard, vuelve a la empaquetada', async () => {
    const tr = fakeTransport({ plans: { madre: plan(remoteRoutine) } })
    await refreshRemote(tr, 'madre')
    tr.remote.plans = {}
    await refreshRemote(tr, 'madre')
    expect(routineFor(profile)!.id).toBe('r')
  })

  it('aplica las ediciones de ejercicios válidas e ignora las raras', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await refreshRemote(fakeTransport({ edits: { polea: { name: 'Polea nueva', weightIncrement: 5 }, prensa: { weightIncrement: -3 } } }), 'madre')
    expect(getExercise('polea')!.name).toBe('Polea nueva')
    expect(getExercise('polea')!.weightIncrement).toBe(5)
    expect(getExercise('prensa')!.weightIncrement).toBe(5) // sin cambios
    expect(Object.keys(getRemoteContent().edits)).toEqual(['polea'])
  })
})

describe('la rutina cambia entre un día y otro', () => {
  it('pasar a la rutina del dashboard empieza por su primer día', async () => {
    const a = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(a.session.id!)
    await finishSession(a.session.id!, t0 + 1000)
    await refreshRemote(fakeTransport({ plans: { madre: plan(remoteRoutine) } }), 'madre')
    const b = await getToday(profile, routineFor(profile)!, t0 + 86_400_000)
    expect(b.session.dayId).toBe('empuje')
    expect(b.session.routineId).toBe('madre')
  })

  it('si el día que tocaba ya no existe, se vuelve al primero', async () => {
    const tr = fakeTransport({ plans: { madre: plan(remoteRoutine) } })
    await refreshRemote(tr, 'madre')
    const a = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(a.session.id!)
    await finishSession(a.session.id!, t0 + 1000)
    tr.remote.plans = { madre: plan({ ...remoteRoutine, days: [{ ...remoteRoutine.days[1], id: 'pierna-nueva' }] }, 2) }
    await refreshRemote(tr, 'madre')
    const b = await getToday(profile, routineFor(profile)!, t0 + 86_400_000)
    expect(b.session.dayId).toBe('pierna-nueva')
  })

  it('un entreno a medias sigue, con los ejercicios nuevos y sin perder lo hecho', async () => {
    const tr = fakeTransport({ plans: { madre: plan(remoteRoutine) } })
    await refreshRemote(tr, 'madre')
    const a = await getToday(profile, routineFor(profile)!, t0)
    await markFirst(a.session.id!)
    // Cambias el día de hoy: quitas la polea y pones prensa.
    tr.remote.plans = { madre: plan({ ...remoteRoutine, days: [{ id: 'empuje', name: 'Empuje', exercises: [{ exercise: 'prensa', sets: 3, reps: [10, 12] }] }, remoteRoutine.days[1]] }, 2) }
    await refreshRemote(tr, 'madre')
    const b = await getToday(profile, routineFor(profile)!, t0 + 3600_000)
    expect(b.session.id).toBe(a.session.id)
    const rows = await db.sets.where('sessionId').equals(a.session.id!).toArray()
    expect(rows.filter((r) => r.exerciseId === 'prensa')).toHaveLength(3)
    expect(rows.filter((r) => r.exerciseId === 'polea' && r.done)).toHaveLength(1)
  })

  it('el umbral de subida (progressAt) de la rutina remota se respeta', async () => {
    await refreshRemote(fakeTransport({ plans: { madre: plan(remoteRoutine) } }), 'madre')
    const r = routineFor(profile)!
    const a = await getToday(profile, r, t0)
    await finishSession(a.session.id!, t0) // empuje
    const b = await getToday(profile, r, t0 + 86_400_000) // pierna: prensa progressAt 12
    for (const s of await db.sets.where('sessionId').equals(b.session.id!).toArray()) {
      await db.sets.update(s.id!, { weight: 50, reps: 11 })
      await updateSet(s.id!, { done: true }, t0 + 86_400_000)
    }
    await finishSession(b.session.id!, t0 + 86_400_000)
    await setSetting('noop', 1)
    const c = await getToday(profile, r, t0 + 2 * 86_400_000) // empuje
    await finishSession(c.session.id!, t0 + 2 * 86_400_000)
    const d = await getToday(profile, r, t0 + 3 * 86_400_000) // pierna otra vez
    const sets = await db.sets.where('sessionId').equals(d.session.id!).toArray()
    expect(sets[0].weight).toBe(50) // 11 < 12: no sube
  })
})
