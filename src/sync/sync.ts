/**
 * Sincronización con el dashboard. Siempre en segundo plano y sin bloquear nada:
 * - Envío: la cola `outbox` (IndexedDB) guarda qué entrenos han cambiado; se envían cuando hay red.
 * - Recepción: al abrir la app se descarga la rutina de esta persona (con tiempo límite)
 *   y se guarda para usarla también sin conexión.
 */
import { getExercise, getRemoteContent, getRoutine, setRemoteContent } from '../content'
import { db, getSetting, setSetting } from '../db/repo'
import { sessionKey, type RemoteRaw, type SessionDoc, type SyncTransport } from './types'

const REMOTE_KEY = 'remoteContent'

export async function buildSessionDoc(sessionId: number, appVersion: string, now = Date.now()): Promise<{ key: string; doc: SessionDoc } | null> {
  const s = await db.sessions.get(sessionId)
  if (!s) return null
  const rows = await db.sets.where('sessionId').equals(sessionId).toArray()
  const day = getRoutine(s.routineId)?.days.find((d) => d.id === s.dayId)
  return {
    key: sessionKey(s.profileId, s.startedAt),
    doc: {
      profileId: s.profileId,
      routineId: s.routineId,
      dayId: s.dayId,
      dayName: day?.name ?? s.dayId,
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
      updatedAt: now,
      appVersion,
      sets: rows
        .sort((a, b) => a.exerciseId.localeCompare(b.exerciseId) || a.setIndex - b.setIndex)
        .map((r) => ({
          exerciseId: r.exerciseId,
          exerciseName: getExercise(r.exerciseId)?.name ?? r.exerciseId,
          setIndex: r.setIndex,
          weight: r.weight,
          reps: r.reps,
          done: r.done,
          doneAt: r.doneAt,
        })),
    },
  }
}

/** Envía todo lo pendiente. Se para en el primer fallo (sin red) y lo reintenta la próxima vez. */
export async function flushOutbox(transport: SyncTransport, token: string, appVersion: string): Promise<{ sent: number; failed: boolean }> {
  let sent = 0
  for (const row of await db.outbox.toArray()) {
    const built = await buildSessionDoc(row.sessionId, appVersion)
    try {
      // Se envía aunque no quede nada hecho: así un "desmarcar" también llega (el dashboard oculta los vacíos).
      if (built) await transport.pushSession(token, built.key, built.doc)
    } catch {
      return { sent, failed: true }
    }
    // Si cambió mientras se enviaba, se queda en la cola para el siguiente envío.
    await db.transaction('rw', db.outbox, async () => {
      const now = await db.outbox.get(row.sessionId)
      if (now && now.queuedAt === row.queuedAt) await db.outbox.delete(row.sessionId)
    })
    sent++
  }
  return { sent, failed: false }
}

/** Aplica la última rutina guardada (sirve sin conexión). */
export async function loadCachedRemote(): Promise<void> {
  const cached = await getSetting<RemoteRaw>(REMOTE_KEY)
  if (cached) setRemoteContent(cached)
}

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])

/**
 * Descarga la rutina de esta persona. Si llega a tiempo y es válida, se usa ya y se guarda.
 * Si no hay red o el dashboard tiene un error, se sigue con lo que hubiera.
 */
export async function refreshRemote(transport: SyncTransport, profileId: string, timeoutMs = 2500): Promise<'updated' | 'same' | 'failed'> {
  let raw: RemoteRaw
  try {
    raw = await withTimeout(transport.fetchRemote(profileId), timeoutMs)
  } catch {
    return 'failed'
  }
  const cached = await getSetting<RemoteRaw>(REMOTE_KEY)
  // Se mezclan los planes: este móvil solo descarga el suyo, pero conserva el resto si los tuviera.
  const merged: RemoteRaw = { plans: { ...(cached?.plans ?? {}), ...raw.plans }, edits: raw.edits }
  for (const [id, p] of Object.entries(raw.plans)) if (p === null) delete merged.plans[id]
  if (JSON.stringify(merged) === JSON.stringify(cached)) return 'same'
  const errors = setRemoteContent(merged)
  if (errors.length) {
    console.warn('[sync] Contenido del dashboard ignorado en parte:', errors)
    // Una rutina mal escrita no sustituye a la última buena que tuviera este móvil.
    const valid = getRemoteContent().plans
    for (const id of Object.keys(merged.plans)) {
      if (id in valid) continue
      if (cached?.plans[id]) merged.plans[id] = cached.plans[id]
      else delete merged.plans[id]
    }
    setRemoteContent(merged)
  }
  await setSetting(REMOTE_KEY, merged)
  return 'updated'
}
