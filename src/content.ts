/**
 * Contenido de la app: lo empaquetado (content/*.json + medios) y, encima, lo que llega del dashboard
 * (rutina de cada persona y ediciones de ejercicios). Ver logic/remoteContent.ts.
 */
import exercisesFile from '../content/exercises.json'
import routinesFile from '../content/routines.json'
import type { Exercise, ExercisesFile, Profile, Routine, RoutinesFile } from './logic/contentSchema'
import { applyEdit, EMPTY_REMOTE, sanitizeRemote, type RemoteContent } from './logic/remoteContent'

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

export const mediaExists = (path: string) => `../content/${path}` in mediaUrls

/** URLs de todos los vídeos, para descargarlos y verlos sin conexión. */
export function allVideoUrls(): string[] {
  return Object.entries(mediaUrls)
    .filter(([k]) => /\.(mp4|webm)$/i.test(k))
    .map(([, v]) => v)
}

export const bundledExercises = exercisesFile as ExercisesFile
export const bundledRoutines = routinesFile as RoutinesFile

const exerciseById = new Map(bundledExercises.exercises.map((e) => [e.id, e]))

export const profiles: Profile[] = bundledRoutines.profiles

let remote: RemoteContent = EMPTY_REMOTE

/** Aplica el contenido del dashboard (ya guardado o recién descargado). Devuelve lo descartado. */
export function setRemoteContent(raw: { plans?: Record<string, unknown>; edits?: unknown } | null): string[] {
  if (!raw) {
    remote = EMPTY_REMOTE
    return []
  }
  const { content, errors } = sanitizeRemote(raw, bundledExercises, profiles.map((p) => p.id), mediaExists)
  remote = content
  return errors
}

export function getRemoteContent(): RemoteContent {
  return remote
}

export function allExercises(): Exercise[] {
  return bundledExercises.exercises.map((e) => applyEdit(e, remote.edits[e.id]))
}

export function getExercise(id: string): Exercise | undefined {
  const e = exerciseById.get(id)
  return e && applyEdit(e, remote.edits[id])
}

export function getProfile(id: string | null | undefined): Profile | undefined {
  return profiles.find((p) => p.id === id)
}

/** La rutina que sigue esta persona: la del dashboard si la hay; si no, la empaquetada. */
export function routineFor(profile: Profile): Routine | undefined {
  return remote.plans[profile.id]?.routine ?? getRoutine(profile.routine)
}

/** Busca una rutina por id (también las del dashboard, para planificar sesiones ya empezadas). */
export function getRoutine(id: string): Routine | undefined {
  for (const p of Object.values(remote.plans)) if (p.routine.id === id) return p.routine
  return bundledRoutines.routines.find((r) => r.id === id)
}
