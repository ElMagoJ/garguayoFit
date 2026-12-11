import { roundKg } from './format'

export interface PlanInput {
  sets: number
  reps: [number, number]
  weightIncrement: number
  startWeight?: number
}

export interface LoggedSet {
  setIndex: number
  weight: number
  reps: number
  done: boolean
}

export interface Plan {
  sets: { weight: number; reps: number }[]
  /** Primera vez con este ejercicio: no hay nada apuntado. */
  firstTime: boolean
  /** Peso nuevo propuesto si toca subir. */
  increaseTo: number | null
  previousWeight: number | null
}

/** Planifica las series de hoy copiando la última sesión. */
export function planSets(input: PlanInput, last: LoggedSet[] | null): Plan {
  const [repMin] = input.reps
  const done = (last ?? []).filter((s) => s.done).sort((a, b) => a.setIndex - b.setIndex)
  if (done.length === 0) {
    const weight = roundKg(input.startWeight ?? 0)
    return { sets: Array.from({ length: input.sets }, () => ({ weight, reps: repMin })), firstTime: true, increaseTo: null, previousWeight: null }
  }
  const lastDone = done[done.length - 1]
  return {
    sets: Array.from({ length: input.sets }, (_, i) => {
      const s = done.find((d) => d.setIndex === i) ?? lastDone
      return { weight: s.weight, reps: s.reps }
    }),
    firstTime: false,
    increaseTo: null,
    previousWeight: Math.max(...done.map((d) => d.weight)),
  }
}
