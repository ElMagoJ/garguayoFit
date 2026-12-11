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

/**
 * Doble progresión. Planifica las series de hoy a partir de la última sesión:
 * - Sin historial: peso de partida (o 0) y el mínimo de veces.
 * - Si la última vez se hicieron TODAS las series previstas, con el mismo peso y llegando
 *   al máximo de veces del rango → hoy sube el peso (+ incremento de la máquina) y se
 *   vuelve al mínimo de veces.
 * - Si no → se repite lo de la última vez, serie a serie.
 */
export function planSets(input: PlanInput, last: LoggedSet[] | null): Plan {
  const [repMin, repMax] = input.reps
  const done = (last ?? []).filter((s) => s.done).sort((a, b) => a.setIndex - b.setIndex)
  if (done.length === 0) {
    const weight = roundKg(input.startWeight ?? 0)
    return { sets: Array.from({ length: input.sets }, () => ({ weight, reps: repMin })), firstTime: true, increaseTo: null, previousWeight: null }
  }
  const lastDone = done[done.length - 1]
  const previousWeight = Math.max(...done.map((d) => d.weight))

  const planned = Array.from({ length: input.sets }, (_, i) => done.find((d) => d.setIndex === i))
  const allTop =
    input.weightIncrement > 0 && planned.every((s) => s !== undefined && s.reps >= repMax && s.weight === previousWeight)
  if (allTop) {
    const increaseTo = roundKg(previousWeight + input.weightIncrement)
    return {
      sets: Array.from({ length: input.sets }, () => ({ weight: increaseTo, reps: repMin })),
      firstTime: false,
      increaseTo,
      previousWeight,
    }
  }

  return {
    sets: Array.from({ length: input.sets }, (_, i) => {
      const s = done.find((d) => d.setIndex === i) ?? lastDone
      return { weight: s.weight, reps: s.reps }
    }),
    firstTime: false,
    increaseTo: null,
    previousWeight,
  }
}
