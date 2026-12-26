import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupError, exportBackup, parseBackup, restoreBackup } from '../src/db/backup'
import { db, finishSession, getToday, updateSet, useDb } from '../src/db/repo'
import { DB_VERSION, openDb } from '../src/db/schema'
import { getProfile, getRoutine } from '../src/content'

vi.mock('../src/content', () => import('./fixtures/content'))

const profile = getProfile('madre')!
const routine = getRoutine(profile.routine)!
let n = 0
beforeEach(() => useDb(openDb(`backup-${++n}-${Date.now()}`)))

describe('copia de seguridad', () => {
  it('exportar → importar en un móvil vacío deja exactamente lo mismo', async () => {
    const t = await getToday(profile, routine, 1_700_000_000_000)
    const first = (await db.sets.where('sessionId').equals(t.session.id!).first())!
    await updateSet(first.id!, { weight: 30, reps: 11 })
    await updateSet(first.id!, { done: true }, 1_700_000_001_000)
    await finishSession(t.session.id!, 1_700_000_002_000)
    await db.settings.put({ key: 'profileId', value: 'madre' })
    const before = await exportBackup()

    useDb(openDb(`backup-empty-${Date.now()}`))
    await restoreBackup(parseBackup(JSON.stringify(before)))
    const after = await exportBackup()
    expect({ ...after, exportedAt: '' }).toEqual({ ...before, exportedAt: '' })
  })

  it('importar sustituye lo que hubiera', async () => {
    await db.settings.put({ key: 'profileId', value: 'padre' })
    await restoreBackup(parseBackup(JSON.stringify({ app: 'garguayofit', kind: 'backup', dbVersion: DB_VERSION, exportedAt: '', settings: [], sessions: [], sets: [] })))
    expect(await db.settings.count()).toBe(0)
  })

  it('acepta copias de la v1 (sin doneAt) y las adapta', () => {
    const b = parseBackup(
      JSON.stringify({
        app: 'garguayofit',
        kind: 'backup',
        dbVersion: 1,
        exportedAt: '',
        settings: [],
        sessions: [{ id: 1, profileId: 'madre', routineId: 'r', dayId: 'A', startedAt: 500, finishedAt: 900 }],
        sets: [{ id: 1, sessionId: 1, profileId: 'madre', exerciseId: 'x', setIndex: 0, weight: 20, reps: 10, done: true }],
      }),
    )
    expect(b.sets[0].doneAt).toBe(500)
  })

  it.each([
    ['texto que no es JSON', 'hola'],
    ['JSON de otra cosa', '{"foo":1}'],
    ['copia de una versión futura', JSON.stringify({ app: 'garguayofit', kind: 'backup', dbVersion: 999, settings: [], sessions: [], sets: [] })],
    ['series dañadas', JSON.stringify({ app: 'garguayofit', kind: 'backup', dbVersion: 2, settings: [], sessions: [], sets: [{ sessionId: 'x' }] })],
  ])('rechaza %s con un mensaje claro', (_, text) => {
    expect(() => parseBackup(text)).toThrow(BackupError)
  })

  it('el código del enlace de este móvil no se cambia por el de la copia', async () => {
    const { db: d } = await import('../src/db/repo')
    const copy = (token: string | null) =>
      parseBackup(JSON.stringify({ app: 'garguayofit', kind: 'backup', dbVersion: 1, sessions: [], sets: [], settings: token ? [{ key: 'syncToken', value: token }, { key: 'syncProfile', value: 'yoli' }] : [] }))
    await d.settings.clear()
    await restoreBackup(copy('viejo'))
    expect((await d.settings.get('syncToken'))?.value).toBe('viejo')
    await d.settings.put({ key: 'syncToken', value: 'nuevo' })
    await restoreBackup(copy('viejo'))
    expect((await d.settings.get('syncToken'))?.value).toBe('nuevo')
    await restoreBackup(copy(null))
    expect((await d.settings.get('syncToken'))?.value).toBe('nuevo')
  })
})
