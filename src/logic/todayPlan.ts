/**
 * Lista de ejercicios de un entreno concreto. Por defecto es la del día de la rutina, pero en el
 * gimnasio se puede cambiar un ejercicio por otro o añadir uno (solo para ese entreno): entonces la
 * sesión guarda su propia lista de ids y aquí se reconstruye con series y repes.
 */
import { CARDIO_EXTRA } from './cardio'
import type { Routine, RoutineDay, RoutineExercise } from './contentSchema'

/** Series y repes para un ejercicio que no está en el día de hoy. */
export const DEFAULT_EXTRA: Omit<RoutineExercise, 'exercise'> = { sets: 3, reps: [6, 10] }

/** Busca el ejercicio en el día; si no, en otro día de la rutina (sus series y repes); si no, 3 × 6-10 (o un tramo si es cardio). */
export function exerciseParams(id: string, day: RoutineDay, routine: Routine, isCardio: (id: string) => boolean = () => false): RoutineExercise {
  const own = day.exercises.find((e) => e.exercise === id)
  if (own) return own
  for (const d of routine.days) {
    const e = d.exercises.find((x) => x.exercise === id)
    if (e) return { exercise: id, sets: e.sets, reps: e.reps, ...(e.progressAt ? { progressAt: e.progressAt } : {}), ...(e.cardio ? { cardio: e.cardio } : {}) }
  }
  return { exercise: id, ...(isCardio(id) ? CARDIO_EXTRA : DEFAULT_EXTRA) }
}

export function todayExercises(day: RoutineDay, routine: Routine, ids?: string[] | null, isCardio?: (id: string) => boolean): RoutineExercise[] {
  if (!ids) return day.exercises
  return [...new Set(ids)].map((id) => exerciseParams(id, day, routine, isCardio))
}

export const idsOf = (list: RoutineExercise[]) => list.map((e) => e.exercise)

/** Cambia el ejercicio de la posición `index` por `to` (si `to` ya está hoy, no hace nada). */
export function swapIn(ids: string[], index: number, to: string): string[] {
  if (ids.includes(to) || index < 0 || index >= ids.length) return ids
  return ids.map((id, i) => (i === index ? to : id))
}

/** Añade `id` justo después de la posición `after` (si ya está hoy, no hace nada). */
export function addAfter(ids: string[], after: number, id: string): string[] {
  if (ids.includes(id)) return ids
  const at = Math.min(Math.max(after + 1, 0), ids.length)
  return [...ids.slice(0, at), id, ...ids.slice(at)]
}

/** Lo que cambió respecto al día de la rutina (para el panel). */
export function planChanges(dayIds: string[], doneIds: string[]): { added: string[]; skipped: string[] } {
  return { added: doneIds.filter((id) => !dayIds.includes(id)), skipped: dayIds.filter((id) => !doneIds.includes(id)) }
}
