/**
 * Modo demo: DATOS INVENTADOS para poder ver y probar el dashboard sin Firebase.
 * Se guardan solo en este navegador (localStorage). No son entrenos de nadie.
 */
import { bundledExercises, bundledRoutines } from '../content'
import type { Routine } from '../logic/contentSchema'
import type { ExerciseEdit, RemotePlan } from '../logic/remoteContent'
import type { SessionDoc } from '../sync/types'
import type { DashboardApi, TokenRow } from './api'
import { newToken } from './logic'

const KEY = 'garguayofit:demo'
interface DemoState {
  plans: Record<string, RemotePlan>
  edits: Record<string, ExerciseEdit>
  tokens: TokenRow[]
  sessions: SessionDoc[]
}

/** Generador con semilla: la demo sale igual cada vez. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

function demoSessions(now: number): SessionDoc[] {
  const rand = rng(7)
  const out: SessionDoc[] = []
  const routine = bundledRoutines.routines[0]
  const exName = (id: string) => bundledExercises.exercises.find((e) => e.id === id)?.name ?? id
  const people = [
    { id: 'jaco', base: 1.3, every: 2 },
    { id: 'yoli', base: 0.8, every: 2 },
    { id: 'celia', base: 1, every: 3 },
  ]
  for (const p of people) {
    const weights = new Map<string, number>()
    let dayIdx = 0
    for (let d = 56; d >= 1; d -= p.every + (rand() < 0.25 ? 1 : 0)) {
      const day = routine.days[dayIdx++ % routine.days.length]
      const day0 = new Date(now - d * 86_400_000)
      day0.setHours(17 + Math.floor(rand() * 3), Math.floor(rand() * 60), 0, 0)
      const startedAt = day0.getTime()
      const sets: SessionDoc['sets'] = []
      for (const re of day.exercises) {
        const inc = bundledExercises.exercises.find((e) => e.id === re.exercise)?.weightIncrement || 2.5
        const w = weights.get(re.exercise) ?? Math.round((15 * p.base) / inc) * inc
        let hit2 = false
        for (let i = 0; i < re.sets; i++) {
          const reps = Math.max(re.reps[0] - 2, Math.min(re.reps[1], re.reps[0] + Math.floor(rand() * 5) - i))
          if (i === 1 && reps >= 10) hit2 = true
          sets.push({ exerciseId: re.exercise, exerciseName: exName(re.exercise), setIndex: i, weight: w, reps, done: true, doneAt: startedAt + i * 120_000 })
        }
        weights.set(re.exercise, hit2 ? w + inc : w)
      }
      out.push({ profileId: p.id, routineId: routine.id, dayId: day.id, dayName: day.name, startedAt, finishedAt: startedAt + 50 * 60_000, updatedAt: startedAt, appVersion: 'demo', sets })
    }
  }
  return out
}

function load(): DemoState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '')
    if (s && Array.isArray(s.sessions)) return s
  } catch {
    /* primera vez */
  }
  return { plans: {}, edits: {}, tokens: [], sessions: demoSessions(Date.now()) }
}

export function createDemoApi(): DashboardApi {
  let state = load()
  const save = () => localStorage.setItem(KEY, JSON.stringify(state))
  const delay = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 120))
  return {
    mode: 'demo',
    onUser(cb) {
      cb({ uid: 'demo', name: 'Modo demo' })
      return () => {}
    },
    signIn: async () => {},
    async signOut() {
      localStorage.removeItem(KEY)
      state = load()
      location.reload()
    },
    adminStatus: () => delay('admin' as const),
    claimAdmin: async () => {},
    listSessions: () => delay(state.sessions),
    getPlans: () => delay(state.plans),
    async savePlan(profileId: string, routine: Routine) {
      state.plans[profileId] = { routine, updatedAt: Date.now() }
      save()
    },
    async deletePlan(profileId) {
      delete state.plans[profileId]
      save()
    },
    getEdits: () => delay(state.edits),
    async saveEdits(edits) {
      state.edits = edits
      save()
    },
    listTokens: () => delay(state.tokens),
    async createToken(profileId) {
      const row = { token: newToken(), profileId, createdAt: Date.now() }
      state.tokens.push(row)
      save()
      return row
    },
    async deleteToken(token) {
      state.tokens = state.tokens.filter((t) => t.token !== token)
      save()
    },
  }
}
