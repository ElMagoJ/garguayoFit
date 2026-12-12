/** Acceso a datos del dashboard. Dos implementaciones: Firebase (real) y demo (datos inventados, en este navegador). */
import type { Routine } from '../logic/contentSchema'
import type { ExerciseEdit, RemotePlan } from '../logic/remoteContent'
import type { SessionDoc } from '../sync/types'

export interface TokenRow {
  token: string
  profileId: string
  createdAt: number
}

export type AdminStatus = 'admin' | 'claimable' | 'denied'

export interface DashboardUser {
  uid: string
  name: string
}

export interface DashboardApi {
  mode: 'firebase' | 'demo'
  onUser(cb: (u: DashboardUser | null) => void): () => void
  signIn(): Promise<void>
  signOut(): Promise<void>
  adminStatus(): Promise<AdminStatus>
  claimAdmin(): Promise<void>
  listSessions(): Promise<SessionDoc[]>
  getPlans(): Promise<Record<string, RemotePlan>>
  savePlan(profileId: string, routine: Routine): Promise<void>
  deletePlan(profileId: string): Promise<void>
  getEdits(): Promise<Record<string, ExerciseEdit>>
  saveEdits(edits: Record<string, ExerciseEdit>): Promise<void>
  listTokens(): Promise<TokenRow[]>
  createToken(profileId: string): Promise<TokenRow>
  deleteToken(token: string): Promise<void>
}
