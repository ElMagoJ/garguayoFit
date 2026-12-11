/**
 * Contenido fijo para los tests de datos. Así, editar content/*.json (quitar los ejemplos,
 * dejar un solo día, ejercicios sin peso…) nunca rompe los tests ni bloquea el despliegue.
 * El único test que lee el contenido real es tests/content.test.ts.
 */
import type { Exercise, Profile, Routine } from '../../src/logic/contentSchema'

const exercises: Exercise[] = [
  { id: 'prensa', name: 'Prensa', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 5, media: { type: 'video', src: null } },
  { id: 'polea', name: 'Polea', photo: null, accessory: 'Cuerda', pulleyHeight: 'Arriba', weightIncrement: 2.5, media: { type: 'video', src: null } },
  { id: 'remo', name: 'Remo', photo: null, accessory: null, pulleyHeight: null, weightIncrement: 2.5, media: { type: 'gif', src: null } },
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

export const getExercise = (id: string) => exercises.find((e) => e.id === id)
export const getProfile = (id: string | null | undefined) => profiles.find((p) => p.id === id)
export const getRoutine = (id: string) => routines.find((r) => r.id === id)
export const mediaUrl = () => null
export const allVideoUrls = () => []
