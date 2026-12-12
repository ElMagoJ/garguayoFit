/**
 * Base de datos local (IndexedDB vía Dexie), versionada.
 *
 * REGLAS PARA CAMBIAR EL ESQUEMA (el historial de la familia no se puede perder):
 * 1. Nunca edites una versión ya publicada: añade una nueva al final de MIGRATIONS.
 * 2. Nunca borres una tabla con datos (`null`) sin copiar antes sus datos en el `upgrade`.
 * 3. Cada versión nueva lleva su test en tests/migrations.test.ts.
 */
import { Dexie, type EntityTable, type Transaction } from 'dexie'

export interface SettingRow {
  key: string
  value: unknown
}

export interface SessionRow {
  id?: number
  profileId: string
  routineId: string
  dayId: string
  /** Epoch ms */
  startedAt: number
  finishedAt: number | null
}

export interface SetRow {
  id?: number
  sessionId: number
  profileId: string
  exerciseId: string
  setIndex: number
  weight: number
  reps: number
  done: boolean
  /** Epoch ms en que se marcó como hecha. Añadido en v2. */
  doneAt: number | null
}

export type AppDb = Dexie & {
  settings: EntityTable<SettingRow, 'key'>
  sessions: EntityTable<SessionRow, 'id'>
  sets: EntityTable<SetRow, 'id'>
}

interface Migration {
  version: number
  stores: Record<string, string | null>
  upgrade?: (tx: Transaction) => Promise<void>
}

export const MIGRATIONS: Migration[] = [
  {
    // v1: esquema inicial.
    version: 1,
    stores: {
      settings: 'key',
      sessions: '++id, profileId, [profileId+startedAt]',
      sets: '++id, sessionId, [profileId+exerciseId]',
    },
  },
  {
    // v2: cada serie guarda cuándo se marcó (doneAt) para ordenar el historial.
    // Las series hechas en v1 toman la hora de inicio de su sesión.
    version: 2,
    stores: {
      sets: '++id, sessionId, [profileId+exerciseId], doneAt',
    },
    upgrade: async (tx) => {
      const sessions = await tx.table<SessionRow, number>('sessions').toArray()
      const startedAt = new Map(sessions.map((s) => [s.id!, s.startedAt]))
      await tx
        .table<SetRow, number>('sets')
        .toCollection()
        .modify((row) => {
          if (row.doneAt === undefined) row.doneAt = row.done ? (startedAt.get(row.sessionId) ?? null) : null
        })
    },
  },
]

export const DB_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version
export const DB_NAME = 'garguayofit'

/** Abre la base de datos aplicando las migraciones hasta `upTo` (los tests usan versiones antiguas). */
export function openDb(name = DB_NAME, upTo = DB_VERSION): AppDb {
  const db = new Dexie(name) as AppDb
  for (const m of MIGRATIONS) {
    if (m.version > upTo) break
    const v = db.version(m.version).stores(m.stores)
    if (m.upgrade) v.upgrade(m.upgrade)
  }
  return db
}
