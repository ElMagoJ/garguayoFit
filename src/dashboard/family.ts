/** Lo que necesitan las vistas de progreso: quién sale, su rutina vigente y el catálogo con las ediciones del panel. */
import { bundledExercises, bundledRoutines, profiles } from '../content'
import { isCardio } from '../logic/cardio'
import type { Exercise, Profile, Routine } from '../logic/contentSchema'
import { applyEdit, type ExerciseEdit, type RemotePlan } from '../logic/remoteContent'

export interface Family {
  /** Personas que se enseñan (la familia y, si se quiere, Pruebas). */
  people: Profile[]
  routineOf(profileId: string): Routine | undefined
  /** Cuándo se guardó su rutina desde el panel (0 si usa la de la app). */
  planUpdatedAt(profileId: string): number
  exercise(id: string): Exercise | undefined
  exName(id: string, fallback?: string): string
}

export function makeFamily(plans: Record<string, RemotePlan>, edits: Record<string, ExerciseEdit>, withHidden: boolean): Family {
  const catalog = new Map(bundledExercises.exercises.map((e) => [e.id, applyEdit(e, edits[e.id])]))
  return {
    people: profiles.filter((p) => withHidden || !p.hidden),
    routineOf: (id) => {
      const p = profiles.find((x) => x.id === id)
      return plans[id]?.routine ?? bundledRoutines.routines.find((r) => r.id === p?.routine)
    },
    planUpdatedAt: (id) => plans[id]?.updatedAt ?? 0,
    exercise: (id) => catalog.get(id),
    exName: (id, fallback) => catalog.get(id)?.name ?? fallback ?? id,
  }
}

const CARDIO_IDS = new Set(bundledExercises.exercises.filter(isCardio).map((e) => e.id))
/** ¿Es de cardio? Lo dice el catálogo (no se edita en el panel), nunca lo que traiga la serie. */
export const isCardioId = (id: string) => CARDIO_IDS.has(id)

const PREF = 'garguayofit:panel:withHidden'
export const loadWithHidden = () => localStorage.getItem(PREF) !== '0'
export const saveWithHidden = (v: boolean) => localStorage.setItem(PREF, v ? '1' : '0')
