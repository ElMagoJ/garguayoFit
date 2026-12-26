/** Lógica pura del dashboard (probada en tests/dashboard.test.ts). */
import { CARDIO_EXTRA, cardioFields, cardioMinutes, cardioOf, DEFAULT_CARDIO, type CardioValues } from '../logic/cardio'
import type { Routine, RoutineDay, RoutineExercise } from '../logic/contentSchema'
import { referenceSetIndex } from '../logic/progression'
import { DEFAULT_EXTRA, exerciseParams, planChanges } from '../logic/todayPlan'
import type { SessionDoc } from '../sync/types'

/** ¿Es de cardio? Lo dice el catálogo; se pasa como parámetro para no depender de él aquí. */
export type IsCardio = (exerciseId: string) => boolean
const noCardio: IsCardio = () => false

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
  sets: ({ setIndex: number; weight: number; reps: number; done: boolean } & Partial<CardioValues>)[]
}

export function groupByExercise(s: SessionDoc): ExerciseGroup[] {
  const map = new Map<string, ExerciseGroup>()
  for (const x of s.sets) {
    const g = map.get(x.exerciseId) ?? { exerciseId: x.exerciseId, exerciseName: x.exerciseName, sets: [] }
    g.sets.push({ setIndex: x.setIndex, weight: x.weight, reps: x.reps, done: x.done, ...cardioFields(x) })
    map.set(x.exerciseId, g)
  }
  for (const g of map.values()) g.sets.sort((a, b) => a.setIndex - b.setIndex)
  return [...map.values()].filter((g) => g.sets.some((x) => x.done))
}

/** Series de fuerza y tramos de cardio marcados en un entreno. */
export function countDone(s: SessionDoc, isCardio: IsCardio = noCardio): { sets: number; tramos: number } {
  const done = s.sets.filter((x) => x.done)
  const tramos = done.filter((x) => isCardio(x.exerciseId)).length
  return { sets: done.length - tramos, tramos }
}

/** "9 series", "9 series · 1 tramo de cardio" o "1 tramo de cardio". */
export function countText({ sets, tramos }: { sets: number; tramos: number }): string {
  const s = `${sets} ${sets === 1 ? 'serie' : 'series'}`
  if (!tramos) return s
  const t = `${tramos} ${tramos === 1 ? 'tramo' : 'tramos'} de cardio`
  return sets ? `${s} · ${t}` : t
}

export interface ProgressPoint {
  date: number
  /** Peso de la serie de referencia (la 2.ª, la que decide si se sube). */
  weight: number
  reps: number
  /** Todas las series hechas ese día, para el tooltip. */
  sets: ({ weight: number; reps: number } & Partial<CardioValues>)[]
  /** Solo cardio: minutos en total ese día (peso y repes van a 0). */
  minutes?: number
}

/** Evolución por ejercicio de una persona, en orden: el peso de la 2.ª serie en cada entreno o, en cardio, los minutos del día. */
export function progressByExercise(sessions: SessionDoc[], profileId: string, isCardio: IsCardio = noCardio): Map<string, { name: string; points: ProgressPoint[] }> {
  const out = new Map<string, { name: string; points: ProgressPoint[] }>()
  for (const s of [...realSessions(sessions)].reverse()) {
    if (s.profileId !== profileId) continue
    for (const g of groupByExercise(s)) {
      const done = g.sets.filter((x) => x.done)
      const tramos = isCardio(g.exerciseId) ? done.flatMap((x) => cardioOf(x) ?? []) : null
      if ((tramos ?? done).length === 0) continue
      const e = out.get(g.exerciseId) ?? { name: g.exerciseName, points: [] }
      e.name = g.exerciseName
      out.set(g.exerciseId, e)
      if (tramos) {
        e.points.push({ date: s.startedAt, weight: 0, reps: 0, minutes: cardioMinutes(done), sets: tramos.map((v) => ({ weight: 0, reps: 0, ...v })) })
        continue
      }
      const ref = done[referenceSetIndex(g.sets.length)] ?? done[0]
      e.points.push({ date: s.startedAt, weight: ref.weight, reps: ref.reps, sets: done.map(({ weight, reps }) => ({ weight, reps })) })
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
  // Corto: el id se queda para siempre y el móvil no admite más de 60.
  const base = slug(name).slice(0, 50).replace(/-$/, '')
  const ids = new Set(routine.days.map((d) => d.id))
  let id = base
  for (let i = 2; ids.has(id); i++) id = `${base}-${i}`
  return id
}

export function addDay(routine: Routine, name: string, firstExercise: string): Routine {
  const day: RoutineDay = { id: newDayId(routine, name), name, exercises: [newRow(firstExercise, false)] }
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
    if (next.cardio === undefined) delete next.cardio
    return next
  })
  return updateDay(routine, dayIndex, { exercises })
}

/** Fila nueva para un ejercicio: 3 × 6-10 o, si es cardio, un tramo con el punto de partida normal. */
export function newRow(exercise: string, cardio: boolean): RoutineExercise {
  return structuredClone(cardio ? { exercise, ...CARDIO_EXTRA, cardio: DEFAULT_CARDIO } : { exercise, ...DEFAULT_EXTRA })
}

/** Cambia el ejercicio de una fila. El peso inicial no se conserva (era del otro ejercicio). Entre fuerza y cardio se empieza de cero: sus series, repes, pesos o minutos no valen para el otro. */
export function swapExercise(routine: Routine, dayIndex: number, exIndex: number, to: string, isCardio: IsCardio = noCardio): Routine {
  const day = routine.days[dayIndex]
  if (isCardio(day.exercises[exIndex].exercise) === isCardio(to)) return updateExercise(routine, dayIndex, exIndex, { exercise: to, startWeight: undefined })
  return updateDay(routine, dayIndex, { exercises: day.exercises.map((e, i) => (i === exIndex ? newRow(to, isCardio(to)) : e)) })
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
 * `replace` o, si no, al final. Series y repes: las de otro día de la rutina o 3 × 6-10. En cardio,
 * si no está en otro día, los tramos que hizo (`did`) quedan como punto de partida.
 */
export function applyGymChange(routine: Routine, dayId: string, add: string, replace: string | null, isCardio: IsCardio = noCardio, did: object[] = []): Routine {
  const copy = structuredClone(routine)
  const day = copy.days.find((d) => d.id === dayId)
  if (!day || day.exercises.some((e) => e.exercise === add)) return copy
  const at = replace ? day.exercises.findIndex((e) => e.exercise === replace) : -1
  let next = exerciseParams(add, { ...day, exercises: [] }, copy, isCardio)
  if (isCardio(add) && !copy.days.some((d) => d.exercises.some((e) => e.exercise === add))) {
    const tramos = did.flatMap((r) => cardioOf(r) ?? [])
    next = newRow(add, true)
    if (tramos.length) next = { ...next, sets: Math.min(tramos.length, 10), cardio: tramos[0] }
  }
  if (at >= 0) day.exercises[at] = next
  else day.exercises.push(next)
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
