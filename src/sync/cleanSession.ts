/**
 * Los entrenos que lee el panel los escribe cualquiera que tenga un enlace personal, y las reglas de
 * Firestore no pueden mirar dentro de la lista de series. Aquí se deja pasar solo lo que tiene la
 * forma correcta: una serie rara se quita, y un entreno raro se ignora entero (nunca rompe el panel).
 */
import { cardioFields } from '../logic/cardio'
import type { SessionDoc, SetDoc } from './types'

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max
/** Fechas entre 2020 y 2100. */
const date = (x: unknown): x is number => num(x, Date.UTC(2020, 0, 1), Date.UTC(2100, 0, 1))
const text = (x: unknown, max: number, fallback: string) => (typeof x === 'string' ? x.slice(0, max) : fallback)

function cleanSet(x: unknown): SetDoc | null {
  if (!isObj(x) || typeof x.exerciseId !== 'string' || !x.exerciseId || x.exerciseId.length > 120) return null
  if (!num(x.setIndex, 0, 200) || !num(x.weight, 0, 2000) || !num(x.reps, 0, 1000)) return null
  return {
    exerciseId: x.exerciseId,
    exerciseName: text(x.exerciseName, 200, x.exerciseId),
    setIndex: x.setIndex,
    weight: x.weight,
    reps: x.reps,
    done: x.done === true,
    doneAt: date(x.doneAt) ? x.doneAt : null,
    ...cardioFields(x),
  }
}

export function cleanSession(x: unknown): SessionDoc | null {
  if (!isObj(x) || typeof x.profileId !== 'string' || typeof x.dayId !== 'string' || !date(x.startedAt) || !Array.isArray(x.sets)) return null
  return {
    profileId: x.profileId,
    routineId: text(x.routineId, 80, ''),
    dayId: x.dayId,
    dayName: text(x.dayName, 120, x.dayId),
    startedAt: x.startedAt,
    finishedAt: date(x.finishedAt) ? x.finishedAt : null,
    updatedAt: date(x.updatedAt) ? x.updatedAt : x.startedAt,
    appVersion: text(x.appVersion, 40, ''),
    sets: x.sets.map(cleanSet).filter((s) => s !== null),
  }
}
