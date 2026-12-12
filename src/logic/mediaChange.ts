/**
 * Cambiar la foto o la animación/vídeo de un ejercicio en content/exercises.json (lo usa el panel).
 * Lógica pura: recibe el JSON tal como está en el repositorio y devuelve el nuevo y qué archivos
 * dejan de usarse (para borrarlos y que la app no los siga descargando).
 */
import type { Exercise, ExercisesFile, Media } from './contentSchema'

export type MediaTarget = 'media' | 'photo'

export interface NewFile {
  /** Ruta dentro de content/, p. ej. "media/videos/x.mp4". */
  path: string
  bytes: Uint8Array
}

const filesOf = (e: Exercise): string[] =>
  [e.photo, e.media.src, ...(e.media.type === 'gif' ? (e.media.frames ?? []) : []), e.media.type === 'video' ? e.media.poster : null].filter(
    (x): x is string => !!x,
  )

/** Extensión → tipo de medio. Devuelve null si no se admite. */
export function kindOf(fileName: string): 'video' | 'image' | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  if (['mp4', 'webm'].includes(ext)) return 'video'
  if (['gif', 'jpg', 'jpeg', 'png', 'webp'].includes(ext)) return 'image'
  return null
}

/** Nombre de archivo único y estable para el ejercicio (el sufijo evita que el móvil use uno viejo en caché). */
export function newPath(exerciseId: string, target: MediaTarget, fileName: string, stamp: number): string {
  const ext = (fileName.toLowerCase().split('.').pop() ?? 'bin').replace('jpeg', 'jpg')
  const folder = target === 'photo' ? 'photos' : kindOf(fileName) === 'video' ? 'videos' : 'gifs'
  return `media/${folder}/${exerciseId}-${stamp.toString(36)}.${ext}`
}

export function applyMediaChange(
  json: string,
  exerciseId: string,
  target: MediaTarget,
  path: string,
  credit?: string,
): { json: string; unused: string[] } {
  const data = JSON.parse(json) as ExercisesFile
  const ex = data.exercises.find((e) => e.id === exerciseId)
  if (!ex) throw new Error(`No existe el ejercicio "${exerciseId}" en exercises.json.`)
  const before = new Set(data.exercises.flatMap(filesOf))

  if (target === 'photo') {
    ex.photo = path
  } else {
    const media: Media =
      kindOf(path) === 'video' ? { type: 'video', src: path, poster: null } : { type: 'gif', src: path, ...(credit ? { credit } : {}) }
    ex.media = media
    // Si se sube un vídeo o animación propios, ya no viene de la base libre.
    if (!credit) delete ex.source
  }

  const after = new Set(data.exercises.flatMap(filesOf))
  return { json: JSON.stringify(data, null, 2) + '\n', unused: [...before].filter((f) => !after.has(f)) }
}
