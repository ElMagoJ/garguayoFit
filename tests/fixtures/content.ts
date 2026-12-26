/**
 * Contenido fijo para los tests de datos. Así, editar content/*.json (quitar los ejemplos,
 * dejar un solo día, ejercicios sin peso…) nunca rompe los tests ni bloquea el despliegue.
 * El único test que lee el contenido real es tests/content.test.ts.
 */
import type { Exercise, Profile, Routine } from '../../src/logic/contentSchema'
import { applyEdit, EMPTY_REMOTE, sanitizeRemote, type RemoteContent } from '../../src/logic/remoteContent'

const exercises: Exercise[] = [
  { id: 'prensa', name: 'Prensa', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 5, media: { type: 'video', src: null } },
  { id: 'polea', name: 'Polea', photo: null, accessory: 'Cuerda', pulleyHeight: 'Arriba', weightIncrement: 2.5, media: { type: 'video', src: null } },
  { id: 'remo', name: 'Remo', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 2.5, media: { type: 'gif', src: null } },
  { id: 'cinta', kind: 'cardio', name: 'Andar en cinta', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 0, media: { type: 'gif', src: null } },
]

const routines: Routine[] = [
  {
    id: 'r',
    name: 'Rutina de test',
    days: [
      { id: 'A', name: 'Día A', exercises: [{ exercise: 'prensa', sets: 3, reps: [10, 12] }, { exercise: 'polea', sets: 3, reps: [10, 12] }] },
      { id: 'B', name: 'Día B', exercises: [{ exercise: 'remo', sets: 3, reps: [8, 12] }, { exercise: 'polea', sets: 2, reps: [12, 15] }] },
    ],
  },
]

export const profiles: Profile[] = [
  { id: 'madre', name: 'Mamá', routine: 'r' },
  { id: 'padre', name: 'Papá', routine: 'r' },
]

// Misma capa de contenido remoto que src/content.ts, sobre el catálogo de test.
let remote: RemoteContent = EMPTY_REMOTE
export function setRemoteContent(raw: { plans?: Record<string, unknown>; edits?: unknown } | null): string[] {
  if (!raw) {
    remote = EMPTY_REMOTE
    return []
  }
  const { content, errors } = sanitizeRemote(raw, { exercises }, profiles.map((p) => p.id), () => true)
  remote = content
  return errors
}
export const getRemoteContent = () => remote

export const getExercise = (id: string) => {
  const e = exercises.find((x) => x.id === id)
  return e && applyEdit(e, remote.edits[id])
}
export const getProfile = (id: string | null | undefined) => profiles.find((p) => p.id === id)
export const getRoutine = (id: string) =>
  Object.values(remote.plans).find((p) => p.routine.id === id)?.routine ?? routines.find((r) => r.id === id)
export const routineFor = (p: Profile) => remote.plans[p.id]?.routine ?? getRoutine(p.routine)
export const mediaUrl = () => null
export const allVideoUrls = () => []
