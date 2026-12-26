/** Contrato de datos con Firestore (ver firestore.rules y el dashboard). */

/** inbox/{token}/sessions/{key}: un entrenamiento tal como lo ve el dashboard. */
export interface SessionDoc {
  profileId: string
  routineId: string
  dayId: string
  dayName: string
  startedAt: number
  finishedAt: number | null
  updatedAt: number
  appVersion: string
  sets: SetDoc[]
}

export interface SetDoc {
  exerciseId: string
  exerciseName: string
  setIndex: number
  weight: number
  reps: number
  done: boolean
  doneAt: number | null
  /** Solo en cardio. Nunca `undefined`: Firestore rechazaría el entreno entero. */
  minutes?: number
  speed?: number
  incline?: number
}

/** Lo que el móvil descarga: plans/{perfil} y catalog/edits. */
export interface RemoteRaw {
  plans: Record<string, unknown>
  edits: unknown
}

export interface SyncTransport {
  pushSession(token: string, key: string, doc: SessionDoc): Promise<void>
  fetchRemote(profileId: string): Promise<RemoteRaw>
}

/** Id remoto estable: el mismo entrenamiento siempre cae en el mismo documento (reenviar no duplica). */
export const sessionKey = (profileId: string, startedAt: number) => `${profileId}-${startedAt}`
