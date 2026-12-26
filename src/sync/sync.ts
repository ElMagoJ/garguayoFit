/**
 * Sincronización con el dashboard. Siempre en segundo plano y sin bloquear nada:
 * - Envío: la cola `outbox` (IndexedDB) guarda qué entrenos han cambiado; se envían cuando hay red.
 * - Recepción: al abrir la app se descarga la rutina de esta persona (con tiempo límite)
 *   y se guarda para usarla también sin conexión.
 */
import { getExercise, getRemoteContent, getRoutine, setRemoteContent } from '../content'
import { cardioFields } from '../logic/cardio'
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
          ...cardioFields(r),
        })),
    },
  }
}

/** Errores de Firestore que no se arreglan reintentando (el servidor dice "no"): ese entreno se descarta y se sigue. */
const PERMANENT = new Set(['permission-denied', 'invalid-argument', 'not-found', 'failed-precondition', 'out-of-range', 'unauthenticated'])
export const isPermanent = (e: unknown) => typeof e === 'object' && e !== null && PERMANENT.has(String((e as { code?: unknown }).code))

/**
 * Envía todo lo pendiente de `profileId` (el perfil del enlace con el que se obtuvo el código).
 * - Entrenos de otro perfil (móvil compartido): se quedan solo en local.
 * - Rechazo permanente (código borrado, datos no válidos): se descarta ese y se sigue con los demás.
 * - Sin red o error pasajero: se para y se reintenta la próxima vez.
 */
export async function flushOutbox(
  transport: SyncTransport,
  token: string,
  profileId: string,
  appVersion: string,
): Promise<{ sent: number; failed: boolean; dropped: number }> {
  let sent = 0
  let dropped = 0
  for (const row of await db.outbox.toArray()) {
    const built = await buildSessionDoc(row.sessionId, appVersion)
    try {
      // Se envía aunque no quede nada hecho: así un "desmarcar" también llega (el dashboard oculta los vacíos).
      if (built && built.doc.profileId === profileId) await transport.pushSession(token, built.key, built.doc)
      else if (built) dropped++
    } catch (e) {
      if (!isPermanent(e)) return { sent, failed: true, dropped }
      console.warn('[sync] Entreno rechazado, se queda solo en el móvil:', built?.key, e)
      dropped++
    }
    // Si cambió mientras se enviaba, se queda en la cola para el siguiente envío.
    await db.transaction('rw', db.outbox, async () => {
      const now = await db.outbox.get(row.sessionId)
      if (now && now.queuedAt === row.queuedAt) await db.outbox.delete(row.sessionId)
    })
    sent++
  }
  return { sent: sent - dropped, failed: false, dropped }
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
