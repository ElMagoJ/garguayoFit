import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { DB_VERSION, MIGRATIONS, openDb } from '../src/db/schema'

let n = 0
const freshName = () => `test-db-${++n}-${Date.now()}`

describe('migraciones de IndexedDB', () => {
  it('las versiones son crecientes y la última es DB_VERSION', () => {
    const versions = MIGRATIONS.map((m) => m.version)
    expect(versions).toEqual([...versions].sort((a, b) => a - b))
    expect(new Set(versions).size).toBe(versions.length)
    expect(versions.at(-1)).toBe(DB_VERSION)
  })

  it('ninguna migración borra una tabla', () => {
    for (const m of MIGRATIONS) for (const v of Object.values(m.stores)) expect(v).not.toBeNull()
  })

  it('v1 → v2 conserva todo el historial y rellena doneAt', async () => {
    const name = freshName()
    const v1 = openDb(name, 1)
    const sessionId = (await v1.sessions.add({
      profileId: 'madre',
      routineId: 'r',
      dayId: 'A',
      startedAt: 1_700_000_000_000,
      finishedAt: 1_700_000_900_000,
    })) as number
    // Filas con la forma de v1 (sin doneAt).
    const v1Row = (setIndex: number, done: boolean) =>
      ({ sessionId, profileId: 'madre', exerciseId: 'polea', setIndex, weight: 20, reps: 12, done }) as never
    await v1.sets.bulkAdd([v1Row(0, true), v1Row(1, true), v1Row(2, false)])
    await v1.settings.put({ key: 'profileId', value: 'madre' })
    v1.close()

    const v2 = openDb(name)
    await v2.open()
    expect(v2.verno).toBe(DB_VERSION)
    const sets = await v2.sets.orderBy('id').toArray()
    expect(sets).toHaveLength(3)
    expect(sets.map((s) => [s.weight, s.reps])).toEqual([
      [20, 12],
      [20, 12],
      [20, 12],
    ])
    expect(sets[0].doneAt).toBe(1_700_000_000_000)
    expect(sets[2].doneAt).toBeNull()
    expect(await v2.sessions.count()).toBe(1)
    expect((await v2.settings.get('profileId'))?.value).toBe('madre')
    // El índice nuevo funciona.
    expect(await v2.sets.where('doneAt').above(0).count()).toBe(2)
    v2.close()
  })

  it('abrir dos veces la versión actual no toca los datos', async () => {
    const name = freshName()
    const a = openDb(name)
    await a.settings.put({ key: 'x', value: 1 })
    a.close()
    const b = openDb(name)
    expect((await b.settings.get('x'))?.value).toBe(1)
    b.close()
  })
})
