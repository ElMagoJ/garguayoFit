/** Utilidades del catálogo para el panel. */
import { mediaUrl } from '../content'
import type { Exercise } from '../logic/contentSchema'

export const thumbOf = (e: Exercise) => mediaUrl(e.photo) ?? (e.media.type === 'gif' ? mediaUrl(e.media.src) : mediaUrl(e.media.poster))

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Filtra por texto (todas las palabras, sin tildes) y por músculo. */
export function filterExercises(list: Exercise[], q: string, muscle: string | null): Exercise[] {
  const words = norm(q).split(/\s+/).filter(Boolean)
  return list.filter((e) => (!muscle || e.muscles?.includes(muscle)) && words.every((w) => norm(`${e.name} ${e.accessory ?? ''} ${e.id}`).includes(w)))
}

