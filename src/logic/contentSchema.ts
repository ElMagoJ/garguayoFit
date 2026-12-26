/** Tipos y validación del contenido editable (content/*.json). Sin dependencias de Vite. */
import { validCardio, type CardioValues } from './cardio'
import { isMuscle } from './muscles'

export type Media =
  | { type: 'video'; src: string | null; poster?: string | null }
  | { type: 'gif'; src: string | null; frames?: string[]; credit?: string }

export interface Exercise {
  id: string
  /** 'cardio': se apuntan minutos, velocidad e inclinación en vez de peso y repes. Sin él, es de fuerza. */
  kind?: 'cardio'
  sample?: boolean
  name: string
  photo: string | null
  accessory: string | null
  pulleyHeight: string | null
  weightIncrement: number
  media: Media
  note?: string
  /** Músculos que trabaja (ids de logic/muscles.ts). */
  muscles?: string[]
  source?: { db: string; id: string; name: string; license: string; url: string }
}

export interface RoutineExercise {
  exercise: string
  sets: number
  reps: [number, number]
  /** Peso de partida opcional (kg) si aún no hay registros. */
  startWeight?: number
  /** Veces en la 2.ª serie para subir de peso la próxima vez (por defecto 10). */
  progressAt?: number
  /** Solo cardio: duración, velocidad e inclinación de partida si aún no hay registros. */
  cardio?: CardioValues
}

export interface RoutineDay {
  id: string
  name: string
  exercises: RoutineExercise[]
}

export interface Routine {
  id: string
  sample?: boolean
  name: string
  days: RoutineDay[]
}

export interface Profile {
  id: string
  name: string
  routine: string
  /** Solo se entra con su enlace: no sale en "¿Quién va a entrenar?" (p. ej. el perfil de pruebas). */
  hidden?: boolean
}

export interface ExercisesFile {
  exercises: Exercise[]
}

export interface RoutinesFile {
  profiles: Profile[]
  routines: Routine[]
}

/** Devuelve la lista de errores (vacía si todo está bien). */
export function validateContent(
  ex: ExercisesFile,
  ro: RoutinesFile,
  mediaExists: (path: string) => boolean,
): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  for (const e of ex.exercises) {
    const where = `Ejercicio "${e.id}"`
    if (!e.id || !/^[a-z0-9-]+$/.test(e.id)) errors.push(`${where}: el id solo puede tener minúsculas, números y guiones.`)
    if (ids.has(e.id)) errors.push(`${where}: id repetido.`)
    ids.add(e.id)
    if (!e.name?.trim()) errors.push(`${where}: falta el nombre.`)
    if (typeof e.weightIncrement !== 'number' || e.weightIncrement < 0)
      errors.push(`${where}: "weightIncrement" debe ser un número ≥ 0 (0 = sin peso).`)
    if (e.kind !== undefined && e.kind !== 'cardio') errors.push(`${where}: "kind" solo puede ser "cardio" (o no estar).`)
    if (e.kind === 'cardio' && e.weightIncrement !== 0) errors.push(`${where}: el cardio no lleva peso ("weightIncrement" debe ser 0).`)
    if (e.muscles !== undefined && (!Array.isArray(e.muscles) || !e.muscles.every(isMuscle)))
      errors.push(`${where}: "muscles" tiene un músculo que no está en la lista.`)
    if (e.photo && !mediaExists(e.photo)) errors.push(`${where}: no existe la foto ${e.photo}.`)
    if (!e.media || (e.media.type !== 'video' && e.media.type !== 'gif'))
      errors.push(`${where}: "media.type" debe ser "video" o "gif".`)
    else {
      if (e.media.src && !mediaExists(e.media.src)) errors.push(`${where}: no existe el medio ${e.media.src}.`)
      if (e.media.type === 'gif')
        for (const f of e.media.frames ?? []) if (!mediaExists(f)) errors.push(`${where}: no existe el fotograma ${f}.`)
    }
  }

  const routineIds = new Set<string>()
  for (const r of ro.routines) {
    routineIds.add(r.id)
    if (typeof r.id !== 'string' || !r.id) errors.push('Hay una rutina sin id.')
    if (!Array.isArray(r.days) || !r.days.length) {
      errors.push(`Rutina "${r.id}": no tiene días.`)
      continue
    }
    const dayIds = new Set<string>()
    for (const d of r.days ?? []) {
      if (typeof d !== 'object' || d === null) {
        errors.push(`Rutina "${r.id}": hay un día vacío.`)
        continue
      }
      if (dayIds.has(d.id)) errors.push(`Rutina "${r.id}": día "${d.id}" repetido.`)
      dayIds.add(d.id)
      if (typeof d.id !== 'string' || !d.id || typeof d.name !== 'string' || !d.name.trim())
        errors.push(`Rutina "${r.id}": cada día necesita id y nombre.`)
      else if (d.id.length > 60 || d.name.length > 60) errors.push(`Rutina "${r.id}": el nombre del día "${d.name.slice(0, 20)}…" es demasiado largo (máx. 60).`)
      if (!Array.isArray(d.exercises) || !d.exercises.length) errors.push(`Rutina "${r.id}", ${d.name}: no tiene ejercicios.`)
      const seen = new Set<string>()
      for (const re of Array.isArray(d.exercises) ? d.exercises : []) {
        if (typeof re !== 'object' || re === null) {
          errors.push(`Rutina "${r.id}", ${d.name}: hay un ejercicio vacío.`)
          continue
        }
        const where = `Rutina "${r.id}", ${d.name}, "${re.exercise}"`
        if (seen.has(re.exercise)) errors.push(`${where}: está dos veces en el mismo día. Pon más series en uno solo.`)
        seen.add(re.exercise)
        if (!ids.has(re.exercise)) errors.push(`${where}: ese ejercicio no está en exercises.json.`)
        if (!Number.isInteger(re.sets) || re.sets < 1 || re.sets > 10) errors.push(`${where}: las series ("sets") deben ser un entero entre 1 y 10.`)
        const [min, max] = (Array.isArray(re.reps) ? re.reps : []) as number[]
        if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > 100)
          errors.push(`${where}: las repes ("reps") deben ser mínimo y máximo, p. ej. [10, 12].`)
        if (re.progressAt !== undefined && (!Number.isInteger(re.progressAt) || re.progressAt < 1))
          errors.push(`${where}: «Sube con» ("progressAt") debe ser un entero ≥ 1.`)
        if (re.startWeight !== undefined && (typeof re.startWeight !== 'number' || re.startWeight < 0 || re.startWeight > 500))
          errors.push(`${where}: el peso inicial ("startWeight") debe ir de 0 a 500 kg.`)
        if (re.cardio !== undefined && !validCardio(re.cardio))
          errors.push(`${where}: la duración, la velocidad o la inclinación de partida no son válidas.`)
      }
    }
  }

  const profileIds = new Set<string>()
  for (const p of ro.profiles) {
    if (profileIds.has(p.id)) errors.push(`Perfil "${p.id}" repetido.`)
    profileIds.add(p.id)
    if (!routineIds.has(p.routine)) errors.push(`Perfil "${p.id}": la rutina "${p.routine}" no existe.`)
    if (p.hidden !== undefined && typeof p.hidden !== 'boolean') errors.push(`Perfil "${p.id}": "hidden" tiene que ser true o false.`)
  }
  if (ro.profiles.length === 0) errors.push('No hay perfiles en routines.json.')
  if (ro.profiles.length > 0 && ro.profiles.every((p) => p.hidden)) errors.push('Todos los perfiles están ocultos: al menos uno tiene que salir al elegir persona.')
  return errors
}

/**
 * Avisos que no impiden guardar: rangos que hacen que la subida de peso no funcione bien.
 * - Mínimo ≥ "sube con": tras subir, la app propone el mínimo, así que basta marcar lo propuesto
 *   para volver a subir la semana siguiente (sube cada semana sin esfuerzo).
 * - Máximo < "sube con": la app nunca propone llegar a la cifra que hace subir.
 */
export function routineWarnings(routine: Routine, nameOf: (id: string) => string = (id) => id, isCardio: (id: string) => boolean = () => false): string[] {
  const out: string[] = []
  for (const d of routine.days ?? [])
    for (const re of d.exercises ?? []) {
      if (isCardio(re.exercise)) continue
      const at = re.progressAt ?? 10
      const [min, max] = re.reps ?? [0, 0]
      const where = `${d.name}, ${nameOf(re.exercise)}`
      if (min >= at) out.push(`${where}: el mínimo (${min}) llega ya a "sube con" (${at}), así que subiría de peso cada semana solo con marcar lo propuesto. Baja el mínimo o sube "sube con".`)
      else if (max < at) out.push(`${where}: el máximo (${max}) no llega a "sube con" (${at}), así que la app nunca propondrá subir de peso.`)
    }
  return out
}
