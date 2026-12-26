/**
 * Ejercicios de cardio (andar en cinta): en vez de peso y repes se apuntan minutos, velocidad e
 * inclinación. Van en la misma tabla de series, con `weight: 0, reps: 0` y tres campos opcionales,
 * así que no hace falta migración ni cambiar las reglas de Firestore.
 */
import type { Exercise } from './contentSchema'

export interface CardioValues {
  /** Duración en minutos. */
  minutes: number
  /** km/h */
  speed: number
  /** Inclinación en % */
  incline: number
}

export type CardioField = keyof CardioValues

/** Límites, y lo que suma cada toque de + o − (para lo demás se escribe el número). */
export const CARDIO_LIMITS: Record<CardioField, { min: number; max: number; step: number }> = {
  minutes: { min: 1, max: 240, step: 1 },
  speed: { min: 0.5, max: 25, step: 0.1 },
  incline: { min: 0, max: 30, step: 0.5 },
}

/** Punto de partida la primera vez, si la rutina no dice otra cosa. */
export const DEFAULT_CARDIO: CardioValues = { minutes: 20, speed: 4, incline: 0 }

/** Series y "repes" de relleno en la rutina: el cardio va por tramos y no cuenta repes. */
export const CARDIO_EXTRA: { sets: number; reps: [number, number] } = { sets: 1, reps: [1, 1] }

export const isCardio = (ex: Pick<Exercise, 'kind'> | null | undefined): boolean => ex?.kind === 'cardio'

const FIELDS = Object.keys(CARDIO_LIMITS) as CardioField[]

export function validCardio(v: unknown): v is CardioValues {
  if (typeof v !== 'object' || v === null) return false
  return FIELDS.every((f) => {
    const n = (v as Record<string, unknown>)[f]
    return typeof n === 'number' && Number.isFinite(n) && n >= CARDIO_LIMITS[f].min && n <= CARDIO_LIMITS[f].max
  })
}

/**
 * Los datos de cardio de una serie, o null si no los tiene o no valen. Acepta cualquier cosa a
 * propósito: el panel lee documentos cuyo interior no comprueban las reglas de Firestore.
 */
export function cardioOf(row: unknown): CardioValues | null {
  if (!validCardio(row)) return null
  return { minutes: row.minutes, speed: row.speed, incline: row.incline }
}

/** Para copiar los campos de cardio sin crear claves `undefined` (Firestore rechaza el entreno entero). */
export const cardioFields = (row: unknown): Partial<CardioValues> => cardioOf(row) ?? {}

const numFmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
export const fmtNum = (n: number) => numFmt.format(n)

/** "20 min · 5,5 km/h · 2 %" */
export const fmtCardio = (v: CardioValues) => `${fmtNum(v.minutes)}\u00a0min · ${fmtNum(v.speed)}\u00a0km/h · ${fmtNum(v.incline)}\u00a0%`

/** Tramos de hoy: lo mismo que la última vez, tramo a tramo; si es la primera, el punto de partida. */
export function planCardio(sets: number, start: CardioValues | undefined, last: { setIndex: number; done: boolean }[] | null): { sets: CardioValues[]; firstTime: boolean } {
  const done = (last ?? [])
    .filter((s) => s.done)
    .sort((a, b) => a.setIndex - b.setIndex)
    .flatMap((s) => {
      const v = cardioOf(s)
      return v ? [{ setIndex: s.setIndex, v }] : []
    })
  if (!done.length) return { sets: Array.from({ length: sets }, () => ({ ...(cardioOf(start) ?? DEFAULT_CARDIO) })), firstTime: true }
  return { sets: Array.from({ length: sets }, (_, i) => ({ ...(done.find((d) => d.setIndex === i) ?? done[done.length - 1]).v })), firstTime: false }
}

/** Minutos de cardio marcados. */
export const cardioMinutes = (sets: { done: boolean }[] | null) => Math.round((sets ?? []).reduce((t, s) => t + (s.done ? (cardioOf(s)?.minutes ?? 0) : 0), 0) * 100) / 100
