/**
 * Modo demo: DATOS INVENTADOS para poder ver y probar el dashboard sin Firebase.
 * Se guardan solo en este navegador (localStorage). No son entrenos de nadie.
 */
import { bundledExercises, bundledRoutines } from '../content'
import type { Routine } from '../logic/contentSchema'
import { planSets } from '../logic/progression'
import type { ExerciseEdit, RemotePlan } from '../logic/remoteContent'
import type { SessionDoc } from '../sync/types'
import type { DashboardApi, TokenRow } from './api'
import { asPlanFor, newRow, newToken } from './logic'

const KEY = 'garguayofit:demo:v4'
const CINTA = 'cinta-andar'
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

/**
 * Diez semanas de entrenos inventados con la rutina PPL de la app. Cada persona tiene sus costumbres
 * (cuántos días va, si se salta series, si hace alguna de más, si se atasca) y las series siguen la
 * misma regla de subida de peso que la app (planSets), para que el panel se vea como se verá de verdad.
 */
function demoSessions(now: number): SessionDoc[] {
  const rand = rng(11)
  const out: SessionDoc[] = []
  const routine = bundledRoutines.routines.find((r) => r.id === 'ppl') ?? bundledRoutines.routines[0]
  const exOf = (id: string) => bundledExercises.exercises.find((e) => e.id === id)
  const people = [
    // fuerza: peso de partida relativo; talento: repes de más sobre lo propuesto; gap: días sin ir (vacaciones)
    { id: 'jaco', strength: 1.25, talent: 0, every: [2, 3], skip3: 0.25, extra: 0.05, gap: [30, 41] },
    { id: 'yoli', strength: 0.8, talent: 1, every: [2, 2, 3], skip3: 0.05, extra: 0.2, gap: null },
    { id: 'celia', strength: 0.95, talent: 1, every: [3, 4, 5], skip3: 0.1, extra: 0, gap: null },
    { id: 'pruebas', strength: 1, talent: 0, every: [6, 8], skip3: 0, extra: 0, gap: null },
  ]
  for (const p of people) {
    const last = new Map<string, { setIndex: number; weight: number; reps: number; done: boolean }[]>()
    let dayIdx = 0
    for (let d = 70; d >= 1; d -= p.every[Math.floor(rand() * p.every.length)]) {
      if (p.gap && d <= p.gap[1] && d >= p.gap[0]) continue
      const day = routine.days[dayIdx++ % routine.days.length]
      const start = new Date(now - d * 86_400_000)
      start.setHours(17 + Math.floor(rand() * 3), Math.floor(rand() * 60), 0, 0)
      const startedAt = start.getTime()
      const sets: SessionDoc['sets'] = []
      let clock = startedAt + 4 * 60_000
      for (const re of day.exercises) {
        if (rand() < 0.04) continue // a veces se saltan un ejercicio entero
        const ex = exOf(re.exercise)
        const inc = ex?.weightIncrement ?? 2.5
        const prev = last.get(re.exercise) ?? null
        const plan = planSets({ sets: re.sets, reps: re.reps, weightIncrement: inc, startWeight: inc > 0 ? Math.round((20 * p.strength) / inc) * inc : 0 }, prev)
        const done: { setIndex: number; weight: number; reps: number; done: boolean }[] = []
        const n = re.sets + (rand() < p.extra ? 1 : 0)
        for (let i = 0; i < n; i++) {
          const target = plan.sets[Math.min(i, plan.sets.length - 1)]
          if (i === re.sets - 1 && rand() < p.skip3) continue
          // Lo propuesto ± cansancio: la última serie suele salir peor. Jaco se atasca en los jalones.
          const stuck = p.id === 'jaco' && re.exercise.startsWith('jalon')
          const reps = Math.max(1, Math.min(re.reps[1] + 1, target.reps + Math.floor(rand() * (2 + p.talent)) - (i >= 2 ? 1 : 0) - (stuck ? 2 : 0)))
          clock += 2 * 60_000 + Math.floor(rand() * 60_000)
          const row = { setIndex: i, weight: target.weight, reps, done: true }
          done.push(row)
          sets.push({ exerciseId: re.exercise, exerciseName: ex?.name ?? re.exercise, ...row, doneAt: clock })
        }
        last.set(re.exercise, done)
      }
      out.push({ profileId: p.id, routineId: routine.id, dayId: day.id, dayName: day.name, startedAt, finishedAt: clock + 60_000, updatedAt: clock, appVersion: 'demo', sets })
    }
  }
  // Un cambio hecho en el gimnasio: en su último entreno, Yoli cambió un ejercicio por el curl bayesian.
  const yoli = out.filter((x) => x.profileId === 'yoli').at(-1)
  const swapped = yoli?.sets.find((x) => x.exerciseId !== 'curl-bayesian')?.exerciseId
  if (yoli && swapped && !yoli.sets.some((x) => x.exerciseId === 'curl-bayesian') && exOf('curl-bayesian'))
    yoli.sets = yoli.sets.map((x) => (x.exerciseId === swapped ? { ...x, exerciseId: 'curl-bayesian', exerciseName: exOf('curl-bayesian')!.name } : x))
  // Cinta al acabar, sin tocar la secuencia aleatoria de arriba: Yoli el primer día de su rutina (la
  // tiene puesta) y Jaco en sus dos últimos entrenos (la añadió en el gimnasio).
  const walk = (s: SessionDoc, tramos: { minutes: number; speed: number; incline: number }[]) => {
    let clock = Math.max(s.startedAt, ...s.sets.map((x) => x.doneAt ?? 0)) + 2 * 60_000
    tramos.forEach((v, setIndex) => {
      clock += v.minutes * 60_000
      s.sets.push({ exerciseId: CINTA, exerciseName: exOf(CINTA)!.name, setIndex, weight: 0, reps: 0, done: true, doneAt: clock, ...v })
    })
    s.finishedAt = clock + 60_000
    s.updatedAt = clock
  }
  if (exOf(CINTA)) {
    out
      .filter((x) => x.profileId === 'yoli' && x.dayId === routine.days[0].id)
      .forEach((s, i) => {
        const main = { minutes: 15 + 2 * i - (i % 4 === 3 ? 5 : 0), speed: 4.5 + Math.floor(i / 3) * 0.5, incline: Math.floor(i / 2) * 0.5 }
        walk(s, i % 3 === 2 ? [main, { minutes: 5, speed: 4, incline: 0 }] : [main])
      })
    out
      .filter((x) => x.profileId === 'jaco')
      .slice(-2)
      .forEach((s, i) => walk(s, [{ minutes: 20 + 5 * i, speed: 5.5, incline: 1 }]))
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
  // En la demo, la familia ya tiene su rutina guardada desde el panel (la PPL), como pasará de verdad.
  const ppl = bundledRoutines.routines.find((r) => r.id === 'ppl')
  const plans: Record<string, RemotePlan> = {}
  if (ppl) for (const p of bundledRoutines.profiles.filter((x) => !x.hidden)) plans[p.id] = { routine: asPlanFor(ppl, p.id, p.name), updatedAt: Date.now() - 80 * 86_400_000 }
  if (plans.yoli && bundledExercises.exercises.some((e) => e.id === CINTA)) plans.yoli.routine.days[0].exercises.push(newRow(CINTA, true))
  return { plans, edits: {}, tokens: [], sessions: demoSessions(Date.now()) }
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
