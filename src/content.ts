/** Carga el contenido empaquetado (JSON + medios) para la app. */
import exercisesFile from '../content/exercises.json'
import routinesFile from '../content/routines.json'
import type { Exercise, ExercisesFile, Profile, Routine, RoutinesFile } from './logic/contentSchema'

const mediaUrls = import.meta.glob('../content/media/**/*', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

/** Convierte una ruta de content/ (p. ej. "media/photos/x.jpg") en la URL final con hash. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null
  return mediaUrls[`../content/${path}`] ?? null
}

/** URLs de todos los vídeos, para descargarlos y verlos sin conexión. */
export function allVideoUrls(): string[] {
  return Object.entries(mediaUrls)
    .filter(([k]) => /\.(mp4|webm)$/i.test(k))
    .map(([, v]) => v)
}

const ex = exercisesFile as ExercisesFile
const ro = routinesFile as RoutinesFile

const exerciseById = new Map(ex.exercises.map((e) => [e.id, e]))

export const profiles: Profile[] = ro.profiles

export function getExercise(id: string): Exercise | undefined {
  return exerciseById.get(id)
}

export function getProfile(id: string | null | undefined): Profile | undefined {
  return ro.profiles.find((p) => p.id === id)
}

export function getRoutine(id: string): Routine | undefined {
  return ro.routines.find((r) => r.id === id)
}
