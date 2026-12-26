import type { ExerciseResult } from '../logic/wins'
/** Operaciones de datos de la app. Todo se guarda primero en local (IndexedDB); el envío al dashboard va por la cola `outbox`. */
import { getExercise, getRoutine } from '../content'
import { cardioFields, isCardio, planCardio, type CardioValues } from '../logic/cardio'
import type { Profile, Routine, RoutineDay, RoutineExercise } from '../logic/contentSchema'
import { calendarDays, sameDay } from '../logic/dates'
import { planSets, type Plan } from '../logic/progression'
import { nextDayId } from '../logic/schedule'
import { addAfter, idsOf, swapIn, todayExercises } from '../logic/todayPlan'
import { openDb, type AppDb, type SessionRow, type SetRow } from './schema'

export let db: AppDb = openDb()

/** Solo para tests. */
export function useDb(next: AppDb) {
  db = next
}

// ---------- Ajustes ----------

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await db.settings.get(key))?.value as T | undefined
}

export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value })
}

// ---------- Cola de envío al dashboard ----------

type ChangeListener = () => void
const changeListeners = new Set<ChangeListener>()
/** El módulo de sincronización se suscribe para enviar en cuanto haya cambios. */
export function onLocalChange(l: ChangeListener) {
  changeListeners.add(l)
  return () => changeListeners.delete(l)
}

export async function enqueue(sessionId: number, now = Date.now()) {
  await db.outbox.put({ sessionId, queuedAt: now })
  changeListeners.forEach((l) => l())
}

// ---------- Historial ----------

/** Series hechas de la sesión más reciente (anterior a `excludeSessionId`) con este ejercicio. */
export async function lastDoneSets(profileId: string, exerciseId: string, excludeSessionId?: number): Promise<SetRow[] | null> {
  const rows = await db.sets.where('[profileId+exerciseId]').equals([profileId, exerciseId]).toArray()
  const done = rows.filter((r) => r.done && r.sessionId !== excludeSessionId && (excludeSessionId === undefined || r.sessionId < excludeSessionId))
  if (done.length === 0) return null
  const lastSession = Math.max(...done.map((r) => r.sessionId))
  return done.filter((r) => r.sessionId === lastSession).sort((a, b) => a.setIndex - b.setIndex)
}

export interface HistoryEntry {
  sessionId: number
  date: number
  sets: ({ weight: number; reps: number } & Partial<CardioValues>)[]
}

export async function getHistory(profileId: string, exerciseId: string): Promise<HistoryEntry[]> {
  const rows = (await db.sets.where('[profileId+exerciseId]').equals([profileId, exerciseId]).toArray()).filter((r) => r.done)
  const bySession = new Map<number, SetRow[]>()
  for (const r of rows) bySession.set(r.sessionId, [...(bySession.get(r.sessionId) ?? []), r])
  const sessions = await db.sessions.bulkGet([...bySession.keys()])
  return sessions
    .filter((s): s is SessionRow => !!s)
    .map((s) => ({
      sessionId: s.id!,
      date: s.startedAt,
      sets: bySession
        .get(s.id!)!
        .sort((a, b) => a.setIndex - b.setIndex)
        .map((r) => ({ weight: r.weight, reps: r.reps, ...cardioFields(r) })),
    }))
    .sort((a, b) => b.date - a.date)
}

// ---------- Sesiones ----------

async function doneCount(sessionId: number) {
  return (await db.sets.where('sessionId').equals(sessionId).toArray()).filter((r) => r.done).length
}

/** Un entreno con algo hecho hace menos de esto se sigue aunque haya pasado la medianoche. */
const ONGOING_MS = 5 * 60 * 60 * 1000

export type TodayState = { kind: 'active'; session: SessionRow } | { kind: 'finished'; session: SessionRow }

/**
 * Decide qué entrenamiento enseñar al abrir la app:
 * - Una sesión sin terminar de hoy (o con su última serie hace menos de 5 h, por si pasa de medianoche) → se continúa.
 *   Si entretanto llegó una rutina nueva y tiene ese mismo día, se sigue con ella.
 * - Una sesión sin terminar de otro día → se cierra (si tiene algo hecho) o se descarta (si está vacía).
 * - Si hoy ya se terminó una → pantalla de "hecho".
 * - Si no → se crea la del siguiente día de la rutina.
 */
export async function getToday(profile: Profile, routine: Routine, now = Date.now()): Promise<TodayState> {
  return db.transaction('rw', db.sessions, db.sets, db.outbox, async () => {
    const sessions = await db.sessions.where('[profileId+startedAt]').between([profile.id, 0], [profile.id, Infinity]).reverse().toArray()
    for (const s of sessions) {
      if (s.finishedAt !== null) {
        // Con fecha futura (el reloj del móvil iba adelantado): no tapa el entreno de hoy.
        if (s.startedAt > now) continue
        break
      }
      const ongoing = sameDay(s.startedAt, now) || now - (await lastActivity(s)) < ONGOING_MS
      if (ongoing && routine.days.some((d) => d.id === s.dayId)) {
        if (s.routineId !== routine.id) {
          await db.sessions.update(s.id!, { routineId: routine.id })
          s.routineId = routine.id
        }
        await ensureSessionSets(s, routine)
        return { kind: 'active', session: s }
      }
      await closeOrDiscard(s)
    }
    const finished = (await db.sessions.where('[profileId+startedAt]').between([profile.id, 0], [profile.id, Infinity]).reverse().toArray()).filter(
      (s) => s.finishedAt !== null,
    )
    const last = finished.find((s) => s.startedAt <= now || sameDay(s.startedAt, now)) ?? finished[0]
    // Si se terminó pasada la medianoche, esa misma tarde ya toca el siguiente.
    if (last && sameDay(last.finishedAt!, now) && (sameDay(last.startedAt, now) || now - last.finishedAt! < ONGOING_MS)) return { kind: 'finished', session: last }
    // Si la rutina cambió (p. ej. la primera vez que se guarda desde el panel) pero tiene el mismo
    // día, se sigue por donde iba en vez de volver al primero.
    const session = await createSession(profile, routine, nextDayId(routine, last?.dayId), now)
    return { kind: 'active', session }
  })
}

/** Cuándo se hizo lo último de un entreno (o cuándo empezó, si no hay nada hecho). */
async function lastActivity(s: SessionRow) {
  const rows = await db.sets.where('sessionId').equals(s.id!).toArray()
  return Math.max(s.startedAt, ...rows.map((r) => r.doneAt ?? 0))
}

async function closeOrDiscard(s: SessionRow) {
  if ((await doneCount(s.id!)) > 0) {
    await db.sessions.update(s.id!, { finishedAt: await lastActivity(s) })
    await db.outbox.put({ sessionId: s.id!, queuedAt: Date.now() })
  } else {
    await db.sets.where('sessionId').equals(s.id!).delete()
    await db.sessions.delete(s.id!)
  }
}

export async function createSession(profile: Profile, routine: Routine, dayId: string, now = Date.now()): Promise<SessionRow> {
  return db.transaction('rw', db.sessions, db.sets, async () => {
    const row: SessionRow = { profileId: profile.id, routineId: routine.id, dayId, startedAt: now, finishedAt: null }
    row.id = (await db.sessions.add(row)) as number
    await ensureSessionSets(row, routine)
    return row
  })
}

export function dayOf(routine: Routine, dayId: string): RoutineDay {
  return routine.days.find((d) => d.id === dayId) ?? routine.days[0]
}

/** Ejercicios de este entreno: los del día, o la lista propia si se cambió en el gimnasio. */
export function sessionExercises(session: SessionRow, routine: Routine): RoutineExercise[] {
  return todayExercises(dayOf(routine, session.dayId), routine, session.exercises, (id) => isCardio(getExercise(id))).filter((e) => getExercise(e.exercise))
}

/**
 * Lo del entreno de hoy más lo que ya se hizo de ejercicios que ya no están: si se quitan desde el
 * panel a mitad de entreno, las series hechas se siguen viendo y contando.
 */
export function withDoneExercises(list: RoutineExercise[], rows: SetRow[]): RoutineExercise[] {
  const known = new Set(idsOf(list))
  const gone = [...new Set(rows.filter((r) => r.done && !known.has(r.exerciseId) && getExercise(r.exerciseId)).map((r) => r.exerciseId))]
  return [...list, ...gone.map((id) => ({ exercise: id, sets: rows.filter((r) => r.exerciseId === id && r.done).length, reps: [6, 10] as [number, number] }))]
}

/** Vuelve a poner en la cola todos los entrenos de una persona (enlace nuevo: lo rechazado con el viejo llega ahora). */
export async function requeueProfile(profileId: string, now = Date.now()) {
  const sessions = await db.sessions.where('[profileId+startedAt]').between([profileId, 0], [profileId, Infinity]).toArray()
  for (const s of sessions) if ((await doneCount(s.id!)) > 0) await enqueue(s.id!, now)
}

/** ¿Había terminado ya algún entreno antes de este? */
export async function hasEarlierSession(session: SessionRow): Promise<boolean> {
  const before = await db.sessions.where('[profileId+startedAt]').between([session.profileId, 0], [session.profileId, session.startedAt], true, false).toArray()
  return before.some((s) => s.finishedAt !== null)
}

async function setTodayList(session: SessionRow, routine: Routine, ids: string[], drop: string[], now: number) {
  await db.transaction('rw', db.sessions, db.sets, async () => {
    const fresh = (await db.sessions.get(session.id!))!
    const rows = await db.sets.where('sessionId').equals(session.id!).toArray()
    // Solo se quita lo que no tiene nada hecho.
    const gone = rows.filter((r) => drop.includes(r.exerciseId) && !r.done)
    await db.sets.bulkDelete(gone.map((r) => r.id!))
    const dayIds = idsOf(dayOf(routine, fresh.dayId).exercises)
    const next = { ...fresh, exercises: ids.join('|') === dayIds.join('|') ? undefined : ids }
    await db.sessions.put(next)
    await ensureSessionSets(next, routine)
  })
  await enqueue(session.id!, now)
}

/** Cambia, solo para hoy, el ejercicio de la posición `index` por otro (si no tiene series hechas). */
export async function swapTodayExercise(session: SessionRow, routine: Routine, index: number, to: string, now = Date.now()) {
  const fresh = (await db.sessions.get(session.id!))!
  const ids = idsOf(sessionExercises(fresh, routine))
  const from = ids[index]
  const rows = await db.sets.where('sessionId').equals(session.id!).toArray()
  if (!from || rows.some((r) => r.exerciseId === from && r.done)) return
  await setTodayList(fresh, routine, swapIn(ids, index, to), [from], now)
}

/** Añade, solo para hoy, un ejercicio justo después de la posición `after`. */
export async function addTodayExercise(session: SessionRow, routine: Routine, after: number, id: string, now = Date.now()) {
  const fresh = (await db.sessions.get(session.id!))!
  await setTodayList(fresh, routine, addAfter(idsOf(sessionExercises(fresh, routine)), after, id), [], now)
}

/** Quita de hoy un ejercicio sin series hechas. */
export async function removeTodayExercise(session: SessionRow, routine: Routine, index: number, now = Date.now()) {
  const fresh = (await db.sessions.get(session.id!))!
  const ids = idsOf(sessionExercises(fresh, routine))
  const rows = await db.sets.where('sessionId').equals(session.id!).toArray()
  const id = ids[index]
  if (!id || ids.length === 1 || rows.some((r) => r.exerciseId === id && r.done)) return
  await setTodayList(fresh, routine, ids.filter((_, i) => i !== index), [id], now)
}

/** Crea las series que falten (p. ej. si la rutina cambió con una actualización). */
export async function ensureSessionSets(session: SessionRow, routine: Routine) {
  const existing = await db.sets.where('sessionId').equals(session.id!).toArray()
  const toAdd: SetRow[] = []
  for (const re of sessionExercises(session, routine)) {
    const have = existing.filter((r) => r.exerciseId === re.exercise).length
    if (have >= re.sets) continue
    const plan = await planFor(session, re.exercise, re)
    for (let i = have; i < re.sets; i++) {
      toAdd.push({
        sessionId: session.id!,
        profileId: session.profileId,
        exerciseId: re.exercise,
        setIndex: i,
        ...plan.sets[i],
        done: false,
        doneAt: null,
      })
    }
  }
  if (toAdd.length) await db.sets.bulkAdd(toAdd)
}

/** Plan del ejercicio para esta sesión según la última vez. */
export async function planFor(session: SessionRow, exerciseId: string, given?: RoutineExercise): Promise<Plan> {
  const ex = getExercise(exerciseId)
  const routine = getRoutine(session.routineId)
  const routineEx = given ?? (routine ? sessionExercises(session, routine).find((e) => e.exercise === exerciseId) : undefined)
  const input = {
    sets: routineEx?.sets ?? 3,
    reps: routineEx?.reps ?? ([10, 12] as [number, number]),
    weightIncrement: ex?.weightIncrement ?? 0,
    startWeight: routineEx?.startWeight,
    progressAt: routineEx?.progressAt,
  }
  const last = await lastDoneSets(session.profileId, exerciseId, session.id)
  if (isCardio(ex)) {
    const c = planCardio(input.sets, routineEx?.cardio, last)
    return { sets: c.sets.map((v) => ({ weight: 0, reps: 0, ...v })), firstTime: c.firstTime, increaseTo: null, previousWeight: null, referenceReps: null, afterBreak: false }
  }
  const lastAt = last?.length ? Math.max(...last.map((r) => r.doneAt ?? 0)) : 0
  const daysSinceLast = lastAt ? calendarDays(lastAt, session.startedAt) : undefined
  return planSets({ ...input, daysSinceLast }, last)
}

/** Datos para la pantalla final: lo de hoy y la última vez de cada ejercicio del día. */
export async function sessionResults(session: SessionRow): Promise<ExerciseResult[]> {
  const routine = getRoutine(session.routineId)
  if (!routine || !routine.days.some((d) => d.id === session.dayId)) return []
  const todayRows = await db.sets.where('sessionId').equals(session.id!).toArray()
  return Promise.all(
    withDoneExercises(sessionExercises(session, routine), todayRows).map(async (re) => ({
      exerciseId: re.exercise,
      cardio: isCardio(getExercise(re.exercise)),
      plan: {
        sets: re.sets,
        reps: re.reps,
        weightIncrement: getExercise(re.exercise)?.weightIncrement ?? 0,
        startWeight: re.startWeight,
        progressAt: re.progressAt,
      },
      today: todayRows.filter((r) => r.exerciseId === re.exercise),
      previous: await lastDoneSets(session.profileId, re.exercise, session.id),
    })),
  )
}

export async function updateSet(id: number, patch: Partial<Pick<SetRow, 'weight' | 'reps' | 'done' | 'minutes' | 'speed' | 'incline'>>, now = Date.now()) {
  const extra = patch.done === undefined ? {} : { doneAt: patch.done ? now : null }
  await db.sets.update(id, { ...patch, ...extra })
  // Solo interesa al dashboard lo marcado (o desmarcado), no cada toque de +/−.
  if (patch.done !== undefined) {
    const row = await db.sets.get(id)
    if (row) await enqueue(row.sessionId, now)
  }
}

/**
 * Descarta el entreno de hoy: borra lo apuntado y vuelve a dejar las series como al empezar
 * (con la propuesta de la última vez). Se queda la misma sesión para que el dashboard reciba
 * el entreno vacío y lo oculte (los móviles no pueden borrar en Firestore, solo escribir).
 */
export async function discardSession(session: SessionRow, routine: Routine, now = Date.now()) {
  await db.transaction('rw', db.sessions, db.sets, async () => {
    await db.sets.where('sessionId').equals(session.id!).delete()
    const fresh = { ...((await db.sessions.get(session.id!)) ?? session), exercises: undefined }
    await db.sessions.put(fresh)
    await ensureSessionSets(fresh, routine)
  })
  await enqueue(session.id!, now)
}

/** Añade una serie de más, como la última. Un tramo de cardio, como ese mismo tramo la vez anterior si lo hubo. */
export async function addExtraSet(sessionId: number, exerciseId: string) {
  // En una transacción, para que dos toques seguidos no creen dos series con el mismo número.
  await db.transaction('rw', db.sets, async () => {
    const rows = (await db.sets.where('sessionId').equals(sessionId).toArray()).filter((r) => r.exerciseId === exerciseId)
    if (rows.length === 0) return
    const last = rows.reduce((a, b) => (b.setIndex > a.setIndex ? b : a))
    const setIndex = last.setIndex + 1
    const before = isCardio(getExercise(exerciseId)) ? (await lastDoneSets(last.profileId, exerciseId, sessionId))?.find((r) => r.setIndex === setIndex) : undefined
    await db.sets.add({ ...last, ...cardioFields(before), id: undefined, setIndex, done: false, doneAt: null, extra: true })
  })
}

/** Quita una serie de más que aún no se ha hecho (las de la rutina no se pueden quitar). */
export async function removeExtraSet(id: number, now = Date.now()) {
  const row = await db.sets.get(id)
  if (!row?.extra || row.done) return
  await db.sets.delete(id)
  await enqueue(row.sessionId, now)
}

/** Vuelve a abrir un entreno terminado (si le dieron a Terminar sin querer). */
export async function reopenSession(id: number, now = Date.now()) {
  await db.sessions.update(id, { finishedAt: null })
  await enqueue(id, now)
}

export async function finishSession(id: number, now = Date.now()) {
  await db.sessions.update(id, { finishedAt: now })
  await enqueue(id, now)
}

/**
 * «Quiero entrenar otra vez hoy» sin querer: si no se ha hecho nada en el segundo entreno del día, se
 * quita y se vuelve a la pantalla de «Hecho». Devuelve si se ha quitado.
 */
export async function dropEmptyRepeat(session: SessionRow, now = Date.now()): Promise<boolean> {
  return db.transaction('rw', db.sessions, db.sets, db.outbox, async () => {
    if ((await doneCount(session.id!)) > 0 || (await db.outbox.get(session.id!))) return false
    const mine = await db.sessions.where('[profileId+startedAt]').between([session.profileId, 0], [session.profileId, Infinity]).toArray()
    if (!mine.some((s) => s.finishedAt !== null && sameDay(s.startedAt, now))) return false
    await db.sets.where('sessionId').equals(session.id!).delete()
    await db.sessions.delete(session.id!)
    return true
  })
}

/** Cambia el día de hoy. Si ya hay algo hecho, se guarda esa sesión y se empieza otra. */
export async function switchDay(session: SessionRow, profile: Profile, routine: Routine, dayId: string, now = Date.now()) {
  return db.transaction('rw', db.sessions, db.sets, db.outbox, async () => {
    if (session.finishedAt === null) await closeOrDiscard(session)
    return createSession(profile, routine, dayId, now)
  })
}
