/** Utilidades del catálogo para el panel. */
import { mediaUrl } from '../content'
import { isCardio } from '../logic/cardio'
import type { Exercise } from '../logic/contentSchema'

export const thumbOf = (e: Exercise) => mediaUrl(e.photo) ?? (e.media.type === 'gif' ? mediaUrl(e.media.src) : mediaUrl(e.media.poster))

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Valor del filtro de músculos que enseña solo el cardio (que no lleva músculos). */
export const CARDIO_FILTER = 'cardio'

/** Cuántos ejercicios hay de cada músculo, y de cardio. */
export function muscleCounts(list: Exercise[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const e of list) for (const x of isCardio(e) ? [CARDIO_FILTER] : (e.muscles ?? [])) m.set(x, (m.get(x) ?? 0) + 1)
  return m
}

/** Filtra por texto (todas las palabras, sin tildes) y por músculo (o cardio). */
export function filterExercises(list: Exercise[], q: string, muscle: string | null): Exercise[] {
  const words = norm(q).split(/\s+/).filter(Boolean)
  const inMuscle = (e: Exercise) => !muscle || (isCardio(e) ? muscle === CARDIO_FILTER : e.muscles?.includes(muscle))
  return list.filter((e) => inMuscle(e) && words.every((w) => norm(`${e.name} ${e.accessory ?? ''} ${e.id}`).includes(w)))
}

