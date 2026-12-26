/**
 * Contenido que llega del dashboard (Firestore) y sustituye al empaquetado:
 * - plans[perfil]: la rutina de esa persona.
 * - edits[ejercicio]: cambios de nombre, accesorio, altura, incremento o nota.
 * Todo se valida contra el catálogo EMPAQUETADO: un error en el dashboard nunca deja la app inservible,
 * como mucho se ignora ese plan o esa edición y se sigue con lo anterior.
 */
import { isMuscle, sortMuscles } from './muscles'
import { validateContent, type Exercise, type ExercisesFile, type Routine } from './contentSchema'

export interface ExerciseEdit {
  name?: string
  accessory?: string | null
  pulleyHeight?: string | null
  weightIncrement?: number
  note?: string | null
  muscles?: string[]
}

export interface RemotePlan {
  routine: Routine
  /** Epoch ms de la última edición en el dashboard. */
  updatedAt: number
}

export interface RemoteContent {
  plans: Record<string, RemotePlan>
  edits: Record<string, ExerciseEdit>
}

export const EMPTY_REMOTE: RemoteContent = { plans: {}, edits: {} }

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const optText = (x: unknown) => x === undefined || x === null || (typeof x === 'string' && x.length <= 200)

export function applyEdit(ex: Exercise, edit: ExerciseEdit | undefined): Exercise {
  if (!edit) return ex
  const out: Exercise = { ...ex }
  if (edit.name) out.name = edit.name
  if (edit.accessory !== undefined) out.accessory = edit.accessory || null
  if (edit.pulleyHeight !== undefined) out.pulleyHeight = edit.pulleyHeight || null
  // El cardio no lleva peso: un incremento guardado por error no lo convierte en ejercicio de peso.
  if (edit.weightIncrement !== undefined && ex.kind !== 'cardio') out.weightIncrement = edit.weightIncrement
  if (edit.note !== undefined) out.note = edit.note || undefined
  if (edit.muscles !== undefined) out.muscles = sortMuscles(edit.muscles)
  return out
}

/** Comprueba lo descargado. Devuelve solo lo válido y la lista de lo descartado (para la consola). */
export function sanitizeRemote(
  raw: { plans?: Record<string, unknown>; edits?: unknown },
  bundled: ExercisesFile,
  profileIds: string[],
  mediaExists: (path: string) => boolean,
): { content: RemoteContent; errors: string[] } {
  const errors: string[] = []
  const edits: Record<string, ExerciseEdit> = {}
  const known = new Set(bundled.exercises.map((e) => e.id))

  if (isObj(raw.edits)) {
    for (const [id, e] of Object.entries(raw.edits)) {
      const ok =
        known.has(id) &&
        isObj(e) &&
        (e.name === undefined || (typeof e.name === 'string' && e.name.trim().length > 0 && e.name.length <= 120)) &&
        optText(e.accessory) &&
        optText(e.pulleyHeight) &&
        optText(e.note) &&
        (e.muscles === undefined || (Array.isArray(e.muscles) && e.muscles.length <= 15 && e.muscles.every(isMuscle))) &&
        (e.weightIncrement === undefined || (typeof e.weightIncrement === 'number' && e.weightIncrement >= 0 && e.weightIncrement <= 50))
      if (ok) edits[id] = e as ExerciseEdit
      else errors.push(`Edición del ejercicio "${id}" ignorada: datos no válidos.`)
    }
  }

  const exercisesWithEdits: ExercisesFile = { exercises: bundled.exercises.map((x) => applyEdit(x, edits[x.id])) }
  const plans: Record<string, RemotePlan> = {}
  for (const [profileId, p] of Object.entries(raw.plans ?? {})) {
    if (!profileIds.includes(profileId)) continue
    if (!isObj(p) || !isObj(p.routine) || typeof p.updatedAt !== 'number') {
      errors.push(`Rutina de "${profileId}" ignorada: formato no válido.`)
      continue
    }
    const routine = p.routine as unknown as Routine
    const problems = validateContent(
      exercisesWithEdits,
      { profiles: [{ id: profileId, name: profileId, routine: String(routine.id) }], routines: [routine] },
      mediaExists,
    )
    if (problems.length) {
      errors.push(`Rutina de "${profileId}" ignorada: ${problems.join(' ')}`)
      continue
    }
    plans[profileId] = { routine, updatedAt: p.updatedAt }
  }
  return { content: { plans, edits }, errors }
}
