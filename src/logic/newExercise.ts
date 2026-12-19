/**
 * Alta de un ejercicio nuevo desde el panel: añade la entrada a content/exercises.json.
 * Lógica pura (recibe y devuelve el JSON como texto) para poder probarla sin GitHub.
 */
import type { Exercise, ExercisesFile, Media } from './contentSchema'
import { toSlug } from './exerciseSource'
import { sortMuscles } from './muscles'

export interface NewExerciseDraft {
  name: string
  muscles: string[]
  accessory: string | null
  pulleyHeight: string | null
  weightIncrement: number
  note?: string | null
}

/** Id legible y único a partir del nombre en español ("Curl de bíceps" → "curl-de-biceps", "-2"…). */
export function exerciseIdFrom(name: string, existing: Iterable<string>): string {
  const taken = new Set(existing)
  const base = toSlug(name).split('-').slice(0, 6).join('-').slice(0, 48).replace(/-+$/, '') || 'ejercicio'
  if (!taken.has(base)) return base
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`
}

/** Problemas del borrador (vacío si se puede guardar). */
export function draftProblems(d: NewExerciseDraft): string[] {
  const out: string[] = []
  if (!d.name.trim()) out.push('Ponle un nombre.')
  if (d.name.length > 120) out.push('El nombre es demasiado largo (máx. 120).')
  if (!(d.weightIncrement >= 0 && d.weightIncrement <= 50)) out.push('Lo que sube cada vez va de 0 a 50 kg (0 si no lleva peso).')
  if (d.muscles.length === 0) out.push('Marca al menos un músculo.')
  return out
}

export function addExerciseToJson(
  json: string,
  draft: NewExerciseDraft,
  media: { path: string | null; credit?: string; source?: Exercise['source'] },
): { json: string; id: string } {
  const data = JSON.parse(json) as ExercisesFile
  const id = exerciseIdFrom(draft.name, data.exercises.map((e) => e.id))
  const m: Media =
    media.path && /\.(mp4|webm)$/i.test(media.path)
      ? { type: 'video', src: media.path, poster: null }
      : { type: 'gif', src: media.path, ...(media.credit ? { credit: media.credit } : {}) }
  const exercise: Exercise = {
    id,
    name: draft.name.trim(),
    photo: null,
    accessory: draft.accessory?.trim() || null,
    pulleyHeight: draft.pulleyHeight?.trim() || null,
    weightIncrement: draft.weightIncrement,
    muscles: sortMuscles(draft.muscles),
    media: m,
    ...(draft.note?.trim() ? { note: draft.note.trim() } : {}),
    ...(media.source ? { source: media.source } : {}),
  }
  data.exercises.push(exercise)
  return { json: JSON.stringify(data, null, 2) + '\n', id }
}
