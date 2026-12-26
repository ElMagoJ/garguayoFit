/** Copia de seguridad en JSON: exportar e importar todo lo guardado en este móvil. */
import { db } from './repo'
import { validCardio } from '../logic/cardio'
import { DB_VERSION, type SessionRow, type SetRow, type SettingRow } from './schema'

export interface Backup {
  app: 'garguayofit'
  kind: 'backup'
  dbVersion: number
  /** Vacío si la copia no trae una fecha válida. */
  exportedAt: string
  settings: SettingRow[]
  sessions: SessionRow[]
  sets: SetRow[]
}

export async function exportBackup(now = new Date()): Promise<Backup> {
  return db.transaction('r', db.settings, db.sessions, db.sets, async () => ({
    app: 'garguayofit',
    kind: 'backup',
    dbVersion: DB_VERSION,
    exportedAt: now.toISOString(),
    settings: await db.settings.toArray(),
    sessions: await db.sessions.toArray(),
    sets: await db.sets.toArray(),
  }))
}

export class BackupError extends Error {}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null

/** Valida y adapta una copia (también de versiones antiguas del esquema). */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('Ese archivo no es una copia de GarguayoFit: no se puede leer.')
  }
  if (!isObj(raw) || raw.app !== 'garguayofit' || raw.kind !== 'backup')
    throw new BackupError('Ese archivo no es una copia de GarguayoFit.')
  if (typeof raw.dbVersion !== 'number' || raw.dbVersion > DB_VERSION)
    throw new BackupError('Esta copia es de una versión más nueva de la app. Actualiza la app y vuelve a intentarlo.')
  if (!Array.isArray(raw.sessions) || !Array.isArray(raw.sets) || !Array.isArray(raw.settings))
    throw new BackupError('La copia está incompleta.')

  const sessions = raw.sessions as SessionRow[]
  if (![...raw.sessions, ...raw.sets, ...raw.settings].every(isObj) || !raw.settings.every((x) => typeof x.key === 'string'))
    throw new BackupError('La copia está dañada.')
  const startedAt = new Map(sessions.map((s) => [s.id, s.startedAt]))
  for (const s of sessions)
    if (
      typeof s.id !== 'number' ||
      typeof s.profileId !== 'string' ||
      typeof s.startedAt !== 'number' ||
      typeof s.dayId !== 'string' ||
      typeof s.routineId !== 'string' ||
      (s.finishedAt !== null && typeof s.finishedAt !== 'number') ||
      (s.exercises !== undefined && !(Array.isArray(s.exercises) && s.exercises.every((e) => typeof e === 'string')))
    )
      throw new BackupError('La copia tiene entrenamientos dañados.')
  if (startedAt.size !== sessions.length) throw new BackupError('La copia tiene entrenamientos repetidos.')
  const sets = (raw.sets as SetRow[]).map((r) => {
    if (typeof r.sessionId !== 'number' || typeof r.exerciseId !== 'string' || typeof r.setIndex !== 'number' || typeof r.weight !== 'number' || typeof r.reps !== 'number')
      throw new BackupError('La copia tiene series dañadas.')
    if ((r.minutes !== undefined || r.speed !== undefined || r.incline !== undefined) && !validCardio(r))
      throw new BackupError('La copia tiene series de cinta dañadas.')
    // Copias de la v1 no tienen doneAt (igual que la migración v1 → v2).
    return { ...r, doneAt: r.doneAt === undefined ? (r.done ? (startedAt.get(r.sessionId) ?? null) : null) : r.doneAt }
  })
  const exportedAt = typeof raw.exportedAt === 'string' && !Number.isNaN(Date.parse(raw.exportedAt)) ? raw.exportedAt : ''
  return { ...(raw as unknown as Backup), exportedAt, sessions, sets, dbVersion: DB_VERSION }
}

/** Ajustes del enlace personal: valen los de este móvil, que son más nuevos que los de la copia. */
const LINK_KEYS = ['syncToken', 'syncProfile']

/** Sustituye todo lo de este móvil por la copia (menos el código de su enlace, si ya tiene uno). */
export async function restoreBackup(b: Backup) {
  await db.transaction('rw', [db.settings, db.sessions, db.sets, db.outbox], async () => {
    const link = (await db.settings.bulkGet(LINK_KEYS)).filter((x) => x !== undefined)
    const keep = link.length === LINK_KEYS.length ? link : []
    await Promise.all([db.settings.clear(), db.sessions.clear(), db.sets.clear(), db.outbox.clear()])
    await db.settings.bulkAdd([...b.settings.filter((x) => !keep.some((k) => k.key === x.key)), ...keep])
    await db.sessions.bulkAdd(b.sessions)
    await db.sets.bulkAdd(b.sets)
    // Se reenvía todo: los envíos son idempotentes (mismo id remoto), así que no duplica nada.
    const now = Date.now()
    await db.outbox.bulkPut(b.sessions.map((s) => ({ sessionId: s.id!, queuedAt: now })))
  })
}

export function backupFileName(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `garguayofit-copia-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`
}

/**
 * Guarda la copia. En Android abre el menú de compartir (WhatsApp, Drive, Archivos…),
 * que es lo más fácil para mandársela a quien les ayuda; si no se puede, la descarga.
 */
export async function saveBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const name = backupFileName()
  const blob = new Blob([JSON.stringify(await exportBackup(), null, 1)], { type: 'application/json' })
  const file = new File([blob], name, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Copia de GarguayoFit' })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return 'downloaded'
}
