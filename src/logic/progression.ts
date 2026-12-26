import type { CardioValues } from './cardio'
import { roundKg } from './format'

/** Veces que hay que hacer en la serie de referencia para subir de peso, si la rutina no dice otra cosa. */
export const DEFAULT_PROGRESS_AT = 10

export interface PlanInput {
  sets: number
  reps: [number, number]
  weightIncrement: number
  startWeight?: number
  /** Veces en la serie de referencia (la 2.ª) para subir de peso. Por defecto 10. */
  progressAt?: number
  /** Días desde la última vez que se hizo el ejercicio (si se sabe). */
  daysSinceLast?: number
}

/** A partir de estos días sin hacer un ejercicio, se propone lo mismo que la última vez. */
export const LONG_BREAK_DAYS = 30

export interface LoggedSet {
  setIndex: number
  weight: number
  reps: number
  done: boolean
}

export interface Plan {
  sets: ({ weight: number; reps: number } & Partial<CardioValues>)[]
  /** Primera vez con este ejercicio: no hay nada guardado. */
  firstTime: boolean
  /** Peso nuevo propuesto si toca subir. */
  increaseTo: number | null
  previousWeight: number | null
  /** Veces que se hicieron en la serie de referencia la última vez (si toca subir). */
  referenceReps: number | null
  /** Hace un mes o más que no se hace: se propone lo mismo que la última vez, sin subir. */
  afterBreak: boolean
}

/**
 * Posición de la serie que decide dentro de las HECHAS: la 2.ª hecha (la última puede salir peor
 * por cansancio). Si se saltaron la 2.ª, decide la siguiente que hicieran. Si la rutina tiene una sola serie, esa.
 */
export const referenceSetIndex = (sets: number) => (sets >= 2 ? 1 : 0)

/**
 * Progresión. Planifica las series de hoy a partir de la última sesión:
 * - Sin historial: peso de partida (o 0) y el mínimo de veces.
 * - Si hace un mes o más que no se hace → lo mismo que la última vez, serie a serie, sin subir nada.
 * - Si la última vez la SEGUNDA serie hecha se marcó con `progressAt` veces o más (10 por defecto)
 *   → hoy sube el peso de esa serie + el incremento de la máquina, y se vuelve al mínimo de veces.
 *   No se mira la última serie a propósito: puede salir peor por cansancio.
 * - Si no → mismo peso que la última vez, serie a serie, y una vez más (sin pasar del máximo del
 *   rango): se invita a mejorar un poco cada semana. Si la última vez ya se llegó al máximo, se repite.
 */
export function planSets(input: PlanInput, last: LoggedSet[] | null): Plan {
  const [repMin] = input.reps
  const progressAt = input.progressAt ?? DEFAULT_PROGRESS_AT
  const done = (last ?? []).filter((s) => s.done).sort((a, b) => a.setIndex - b.setIndex)
  if (done.length === 0) {
    const weight = roundKg(input.startWeight ?? 0)
    return {
      sets: Array.from({ length: input.sets }, () => ({ weight, reps: repMin })),
      firstTime: true,
      increaseTo: null,
      previousWeight: null,
      referenceReps: null,
      afterBreak: false,
    }
  }
  const lastDone = done[done.length - 1]
  const previousWeight = Math.max(...done.map((d) => d.weight))

  const sameAs = (i: number) => done.find((d) => d.setIndex === i) ?? lastDone
  if ((input.daysSinceLast ?? 0) >= LONG_BREAK_DAYS) {
    return {
      sets: Array.from({ length: input.sets }, (_, i) => ({ weight: sameAs(i).weight, reps: sameAs(i).reps })),
      firstTime: false,
      increaseTo: null,
      previousWeight,
      referenceReps: null,
      afterBreak: true,
    }
  }

  const ref = done[referenceSetIndex(input.sets)]
  if (input.weightIncrement > 0 && ref && ref.reps >= progressAt) {
    const increaseTo = roundKg(ref.weight + input.weightIncrement)
    return {
      sets: Array.from({ length: input.sets }, () => ({ weight: increaseTo, reps: repMin })),
      firstTime: false,
      increaseTo,
      previousWeight,
      referenceReps: ref.reps,
      afterBreak: false,
    }
  }

  const [, repMax] = input.reps
  return {
    // Mismo peso y una vez más que la última vez (sin pasar del máximo del rango): 60×7 → hoy 60×8.
    sets: Array.from({ length: input.sets }, (_, i) => {
      const s = sameAs(i)
      return { weight: s.weight, reps: Math.max(s.reps, Math.min(s.reps + 1, repMax)) }
    }),
    firstTime: false,
    increaseTo: null,
    previousWeight,
    referenceReps: null,
    afterBreak: false,
  }
}
