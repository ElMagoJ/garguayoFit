/** Lógica pura del dashboard (probada en tests/dashboard.test.ts). */
import type { Routine, RoutineDay, RoutineExercise } from '../logic/contentSchema'
import { referenceSetIndex } from '../logic/progression'
import { exerciseParams, planChanges } from '../logic/todayPlan'
import type { SessionDoc } from '../sync/types'

/** Entrenos con al menos una serie hecha, del más reciente al más antiguo. */
export function realSessions(sessions: SessionDoc[]): SessionDoc[] {
  // El mismo entreno puede estar en dos sitios si se cambió el código del enlace: se queda la versión más nueva.
  const byKey = new Map<string, SessionDoc>()
  for (const s of sessions) {
    const k = `${s.profileId}-${s.startedAt}`
    const prev = byKey.get(k)
    if (!prev || s.updatedAt > prev.updatedAt) byKey.set(k, s)
  }
  return [...byKey.values()].filter((s) => s.sets.some((x) => x.done)).sort((a, b) => b.startedAt - a.startedAt)
}

export interface ExerciseGroup {
  exerciseId: string
  exerciseName: string
  sets: { setIndex: number; weight: number; reps: number; done: boolean }[]
}

export function groupByExercise(s: SessionDoc): ExerciseGroup[] {
  const map = new Map<string, ExerciseGroup>()
  for (const x of s.sets) {
    const g = map.get(x.exerciseId) ?? { exerciseId: x.exerciseId, exerciseName: x.exerciseName, sets: [] }
    g.sets.push({ setIndex: x.setIndex, weight: x.weight, reps: x.reps, done: x.done })
    map.set(x.exerciseId, g)
  }
  for (const g of map.values()) g.sets.sort((a, b) => a.setIndex - b.setIndex)
  return [...map.values()].filter((g) => g.sets.some((x) => x.done))
}

export interface ProgressPoint {
  date: number
  /** Peso de la serie de referencia (la 2.ª, la que decide si se sube). */
  weight: number
  reps: number
  /** Todas las series hechas ese día, para el tooltip. */
  sets: { weight: number; reps: number }[]
}

/** Evolución por ejercicio de una persona: el peso de la 2.ª serie en cada entreno, en orden. */
export function progressByExercise(sessions: SessionDoc[], profileId: string): Map<string, { name: string; points: ProgressPoint[] }> {
  const out = new Map<string, { name: string; points: ProgressPoint[] }>()
  for (const s of [...realSessions(sessions)].reverse()) {
    if (s.profileId !== profileId) continue
    for (const g of groupByExercise(s)) {
      const done = g.sets.filter((x) => x.done)
      if (done.length === 0) continue
      const ref = done[referenceSetIndex(g.sets.length)] ?? done[0]
      const e = out.get(g.exerciseId) ?? { name: g.exerciseName, points: [] }
      e.name = g.exerciseName
      e.points.push({ date: s.startedAt, weight: ref.weight, reps: ref.reps, sets: done.map(({ weight, reps }) => ({ weight, reps })) })
      out.set(g.exerciseId, e)
    }
  }
  return out
}

export interface PersonSummary {
  profileId: string
  lastAt: number | null
  last30: number
  total: number
}

export function summarize(sessions: SessionDoc[], profileIds: string[], now = Date.now()): PersonSummary[] {
  const real = realSessions(sessions)
  return profileIds.map((profileId) => {
    const mine = real.filter((s) => s.profileId === profileId)
    return {
      profileId,
      lastAt: mine[0]?.startedAt ?? null,
      last30: mine.filter((s) => now - s.startedAt <= 30 * 86_400_000).length,
      total: mine.length,
    }
  })
}

// ---------- Edición de rutinas (inmutable) ----------

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list
  const next = [...list]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

export function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'dia'
  )
}

/** Id de día nuevo y único. Los ids de los días existentes NO cambian al renombrar (el historial los usa). */
export function newDayId(routine: Routine, name: string): string {
  const base = slug(name)
  const ids = new Set(routine.days.map((d) => d.id))
  let id = base
  for (let i = 2; ids.has(id); i++) id = `${base}-${i}`
  return id
}

export function addDay(routine: Routine, name: string, firstExercise: string): Routine {
  const day: RoutineDay = { id: newDayId(routine, name), name, exercises: [{ exercise: firstExercise, sets: 3, reps: [10, 12] }] }
  return { ...routine, days: [...routine.days, day] }
}

export function updateDay(routine: Routine, dayIndex: number, patch: Partial<RoutineDay>): Routine {
  return { ...routine, days: routine.days.map((d, i) => (i === dayIndex ? { ...d, ...patch } : d)) }
}

export function updateExercise(routine: Routine, dayIndex: number, exIndex: number, patch: Partial<RoutineExercise>): Routine {
  const day = routine.days[dayIndex]
  const exercises = day.exercises.map((e, i) => {
    if (i !== exIndex) return e
    const next = { ...e, ...patch }
    // Campos opcionales vacíos fuera, para no guardar "undefined".
    if (next.startWeight === undefined || Number.isNaN(next.startWeight)) delete next.startWeight
    if (next.progressAt === undefined || Number.isNaN(next.progressAt)) delete next.progressAt
    return next
  })
  return updateDay(routine, dayIndex, { exercises })
}

/** Rutina lista para guardar en el dashboard de una persona: su id pasa a ser el de la persona. */
export function asPlanFor(routine: Routine, profileId: string, profileName: string): Routine {
  const copy = structuredClone(routine)
  const wasSample = copy.sample
  delete copy.sample
  return { ...copy, id: profileId, name: copy.name && !wasSample ? copy.name : `Rutina de ${profileName}` }
}

/** Código de enlace personal: 128 bits aleatorios en base64url (22 caracteres). */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Dirección de la app a partir de la del dashboard (misma carpeta). */
export function appUrlFrom(dashboardHref: string): string {
  const u = new URL(dashboardHref)
  u.search = ''
  u.hash = ''
  u.pathname = u.pathname.replace(/dashboard(\.html)?\/?$/, '')
  return u.toString()
}

/** Series que trabajan cada músculo en un día (cuenta todas las series del ejercicio en cada músculo que tenga). */
export function muscleSets(exercises: RoutineExercise[], musclesOf: (id: string) => readonly string[] | undefined): Map<string, number> {
  const out = new Map<string, number>()
  for (const re of exercises) for (const m of musclesOf(re.exercise) ?? []) out.set(m, (out.get(m) ?? 0) + (Number.isFinite(re.sets) ? re.sets : 0))
  return out
}

/** Lo mismo para una vuelta entera a la rutina (todos sus días una vez). */
export function routineMuscleSets(routine: Routine, musclesOf: (id: string) => readonly string[] | undefined): Map<string, number> {
  const out = new Map<string, number>()
  for (const d of routine.days) for (const [m, n] of muscleSets(d.exercises, musclesOf)) out.set(m, (out.get(m) ?? 0) + n)
  return out
}

/**
 * Pasa a la rutina un cambio hecho en el gimnasio: `add` entra en el día `dayId`, en lugar de
 * `replace` (con sus series y repes) o, si no, al final (con las de otro día de la rutina o 3 × 8-12).
 */
export function applyGymChange(routine: Routine, dayId: string, add: string, replace: string | null): Routine {
  const copy = structuredClone(routine)
  const day = copy.days.find((d) => d.id === dayId)
  if (!day || day.exercises.some((e) => e.exercise === add)) return copy
  const at = replace ? day.exercises.findIndex((e) => e.exercise === replace) : -1
  if (at >= 0) {
    const old = day.exercises[at]
    day.exercises[at] = { exercise: add, sets: old.sets, reps: old.reps, ...(old.progressAt ? { progressAt: old.progressAt } : {}) }
  } else day.exercises.push(exerciseParams(add, { ...day, exercises: [] }, copy))
  return copy
}

export interface GymChange {
  key: string
  profileId: string
  date: number
  dayId: string
  dayName: string
  added: string[]
  skipped: string[]
}

/** Entrenos recientes en los que hicieron ejercicios que no están en ese día de su rutina actual. */
/** `since` por persona: lo anterior a su última rutina guardada se comparó con otra rutina y no cuenta. */
export function gymChanges(sessions: SessionDoc[], routineOf: (profileId: string) => Routine | undefined, since: number | ((profileId: string) => number)): GymChange[] {
  const from = typeof since === 'number' ? () => since : since
  const out: GymChange[] = []
  for (const s of realSessions(sessions)) {
    if (s.startedAt < from(s.profileId)) continue
    const day = routineOf(s.profileId)?.days.find((d) => d.id === s.dayId)
    if (!day) continue
    const done = [...new Set(s.sets.filter((x) => x.done).map((x) => x.exerciseId))]
    const { added, skipped } = planChanges(day.exercises.map((e) => e.exercise), done)
    if (added.length) out.push({ key: `${s.profileId}-${s.startedAt}`, profileId: s.profileId, date: s.startedAt, dayId: s.dayId, dayName: day.name, added, skipped })
  }
  return out
}
