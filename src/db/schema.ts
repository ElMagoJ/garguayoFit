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
  /** Ejercicios de este entreno si se cambiaron en el gimnasio (ids en orden). Sin índice: no necesita migración. */
  exercises?: string[]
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
  /** Serie de más, añadida en el gimnasio (no viene de la rutina). Sin índice: no necesita migración. */
  extra?: boolean
  /** Solo cardio (con weight y reps a 0): ver logic/cardio.ts. Sin índice: no necesitan migración. */
  minutes?: number
  speed?: number
  incline?: number
}

/** Sesión pendiente de enviar al dashboard. Añadido en v3. */
export interface OutboxRow {
  sessionId: number
  /** Epoch ms del último cambio: si cambia mientras se envía, se vuelve a enviar. */
  queuedAt: number
}

export type AppDb = Dexie & {
  settings: EntityTable<SettingRow, 'key'>
  sessions: EntityTable<SessionRow, 'id'>
  sets: EntityTable<SetRow, 'id'>
  outbox: EntityTable<OutboxRow, 'sessionId'>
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
  {
    // v3: cola de envío al dashboard. Todo el historial que ya hubiera se pone en cola
    // para que el dashboard lo vea desde el primer día.
    version: 3,
    stores: {
      outbox: 'sessionId',
    },
    upgrade: async (tx) => {
      const sets = await tx.table<SetRow, number>('sets').toArray()
      const withDone = new Set(sets.filter((r) => r.done).map((r) => r.sessionId))
      const now = Date.now()
      await tx.table<OutboxRow, number>('outbox').bulkPut([...withDone].map((sessionId) => ({ sessionId, queuedAt: now })))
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
