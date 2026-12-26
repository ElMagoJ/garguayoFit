/**
 * Lectura de los entrenos para el panel: récords, rachas, estancamientos y la ficha de cada
 * ejercicio por persona. Lógica pura (probada en tests/insights.test.ts).
 */
import { cardioMinutes, cardioOf, planCardio, type CardioValues } from '../logic/cardio'
import type { Routine } from '../logic/contentSchema'
import { planSets, referenceSetIndex } from '../logic/progression'
import { nextDayId } from '../logic/schedule'
import type { SessionDoc } from '../sync/types'
import { countDone, realSessions, type IsCardio } from './logic'

const DAY = 86_400_000
const noCardio: IsCardio = () => false

/** Color de cada persona en las gráficas (validado para el fondo oscuro del panel, ver DECISIONS.md). */
export const PERSON_COLORS: Record<string, string> = { jaco: '#338ced', yoli: '#e76624', celia: '#00a888' }
export const OTHER_COLOR = '#8b8e95'
export const colorOf = (profileId: string) => PERSON_COLORS[profileId] ?? OTHER_COLOR

/** En cardio, peso y repes van a 0 y los datos son minutos, velocidad e inclinación. */
export interface SetLite extends Partial<CardioValues> {
  weight: number
  reps: number
  /** Posición de la serie en la rutina (0 = 1.ª). Hace falta para proponer lo mismo que la app. */
  setIndex?: number
}

export interface ExerciseSession {
  date: number
  sessionKey: string
  sets: SetLite[]
  /** La serie que decide (la 2.ª hecha). En cardio, `ref` y `top` son el total del día: solo llevan `minutes`. */
  ref: SetLite
  top: SetLite
}

export interface Best extends SetLite {
  date: number
}

/** ¿`a` es mejor serie que `b`? Más peso gana; con el mismo peso, más repes. En cardio (todo a 0), más minutos. */
export const isBetter = (a: SetLite, b: SetLite | null) =>
  !b || a.weight > b.weight || (a.weight === b.weight && (a.reps > b.reps || (a.reps === b.reps && (a.minutes ?? 0) > (b.minutes ?? 0))))

const topOf = (sets: SetLite[]) => sets.reduce((best, s) => (isBetter(s, best) ? s : best))

/** Lo que hizo una persona en un ejercicio, del entreno más antiguo al más reciente (solo series hechas; en cardio, solo tramos con datos válidos). */
export function historyFor(sessions: SessionDoc[], profileId: string, exerciseId: string, cardio = false): ExerciseSession[] {
  const out: ExerciseSession[] = []
  for (const s of [...realSessions(sessions)].reverse()) {
    if (s.profileId !== profileId) continue
    const all = s.sets.filter((x) => x.exerciseId === exerciseId)
    const done = all.filter((x) => x.done).sort((a, b) => a.setIndex - b.setIndex)
    if (cardio) {
      const tramos = done.flatMap((x) => {
        const v = cardioOf(x)
        return v ? [{ weight: 0, reps: 0, setIndex: x.setIndex, ...v }] : []
      })
      const day = { weight: 0, reps: 0, minutes: cardioMinutes(done) }
      if (tramos.length) out.push({ date: s.startedAt, sessionKey: `${s.profileId}-${s.startedAt}`, sets: tramos, ref: day, top: day })
      continue
    }
    const sets = done.map(({ weight, reps, setIndex }) => ({ weight, reps, setIndex }))
    if (sets.length === 0) continue
    out.push({ date: s.startedAt, sessionKey: `${s.profileId}-${s.startedAt}`, sets, ref: sets[referenceSetIndex(all.length)] ?? sets.at(-1)!, top: topOf(sets) })
  }
  return out
}

export function bestOf(history: ExerciseSession[]): Best | null {
  let best: Best | null = null
  for (const h of history) if (isBetter(h.top, best)) best = { ...h.top, date: h.date }
  return best
}

/** Ejercicios que aparecen en los entrenos, con el nombre más reciente que traían. */
export function exercisesSeen(sessions: SessionDoc[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const s of [...realSessions(sessions)].reverse()) for (const x of s.sets) if (x.done) out.set(x.exerciseId, x.exerciseName)
  return out
}

export interface PrEvent {
  profileId: string
  exerciseId: string
  exerciseName: string
  date: number
  from: Best
  to: Best
}

/** Récords: cada vez que alguien supera su mejor serie anterior en un ejercicio (la primera vez no cuenta, y el cardio tampoco). Del más reciente al más antiguo. */
export function prEvents(sessions: SessionDoc[], isCardio: IsCardio = noCardio): PrEvent[] {
  const out: PrEvent[] = []
  const best = new Map<string, Best>()
  for (const s of [...realSessions(sessions)].reverse()) {
    const byEx = new Map<string, { name: string; sets: SetLite[] }>()
    for (const x of s.sets) {
      if (!x.done || isCardio(x.exerciseId)) continue
      const e = byEx.get(x.exerciseId) ?? { name: x.exerciseName, sets: [] }
      e.sets.push({ weight: x.weight, reps: x.reps })
      byEx.set(x.exerciseId, e)
    }
    for (const [exerciseId, { name, sets }] of byEx) {
      const key = `${s.profileId}|${exerciseId}`
      const top = topOf(sets)
      const prev = best.get(key)
      if (!prev) {
        best.set(key, { ...top, date: s.startedAt })
        continue
      }
      // Récord = más peso que nunca en ese ejercicio. Con la doble progresión, cada repe de más
      // superaría la mejor serie y casi todo serían récords: el peso es lo que de verdad cuenta.
      if (top.weight > prev.weight) {
        out.push({ profileId: s.profileId, exerciseId, exerciseName: name, date: s.startedAt, from: prev, to: { ...top, date: s.startedAt } })
      }
      if (isBetter(top, prev)) best.set(key, { ...top, date: s.startedAt })
    }
  }
  return out.reverse()
}

export interface Stall {
  exerciseId: string
  exerciseName: string
  weight: number
  sessions: number
  since: number
}

/**
 * Ejercicios en los que lleva varios entrenos seguidos (los más recientes) con el mismo peso en la
 * serie que decide. Sirve para pensar si cambiar el rango, el ejercicio o la técnica. El cardio no cuenta.
 */
export function stalls(sessions: SessionDoc[], profileId: string, minSessions = 4, isCardio: IsCardio = noCardio, now = Date.now()): Stall[] {
  const names = exercisesSeen(sessions)
  const out: Stall[] = []
  for (const [exerciseId, exerciseName] of names) {
    if (isCardio(exerciseId)) continue
    const h = historyFor(sessions, profileId, exerciseId)
    // Lo que hace más de un mes que no hace ya no es un atasco.
    if (h.length < minSessions || now - h.at(-1)!.date > 30 * DAY) continue
    const w = h.at(-1)!.ref.weight
    if (w === 0) continue
    let n = 0
    for (let i = h.length - 1; i >= 0 && h[i].ref.weight === w; i--) n++
    if (n >= minSessions) out.push({ exerciseId, exerciseName, weight: w, sessions: n, since: h[h.length - n].date })
  }
  return out.sort((a, b) => b.sessions - a.sessions)
}

/** Lunes a las 00:00 (hora local) de la semana de `t`. */
export function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** `n` días de calendario después (no 24 h: los días del cambio de hora duran 23 o 25). */
export function addDays(t: number, n: number): number {
  const d = new Date(t)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

/** 0 = lunes … 6 = domingo. */
const dayIndex = (t: number) => (new Date(t).getDay() + 6) % 7

/** Días de la semana de `now` (lunes → domingo) en que entrenó. */
export function weekDays(sessions: SessionDoc[], profileId: string, now = Date.now()): boolean[] {
  const start = weekStart(now)
  const days = Array<boolean>(7).fill(false)
  for (const s of realSessions(sessions)) {
    if (s.profileId !== profileId || weekStart(s.startedAt) !== start) continue
    days[dayIndex(s.startedAt)] = true
  }
  return days
}

/** Semanas seguidas con al menos un entreno. Si esta semana aún no ha ido, cuenta hasta la pasada (la racha sigue viva). */
export function streakWeeks(sessions: SessionDoc[], profileId: string, now = Date.now()): number {
  const weeks = new Set(
    realSessions(sessions)
      .filter((s) => s.profileId === profileId)
      .map((s) => weekStart(s.startedAt)),
  )
  let w = weekStart(now)
  if (!weeks.has(w)) w = weekStart(w - DAY)
  let n = 0
  while (weeks.has(w)) {
    n++
    w = weekStart(w - DAY)
  }
  return n
}

/** Entrenos por día de las últimas `weeks` semanas: [semana][día], de la más antigua a la actual. */
export function activity(sessions: SessionDoc[], profileId: string, now = Date.now(), weeks = 12): number[][] {
  const first = addDays(weekStart(now), -(weeks - 1) * 7)
  const grid = Array.from({ length: weeks }, () => Array<number>(7).fill(0))
  for (const s of realSessions(sessions)) {
    if (s.profileId !== profileId || s.startedAt < first) continue
    const ws = weekStart(s.startedAt)
    const wi = Math.round((ws - first) / (7 * DAY))
    if (wi >= 0 && wi < weeks) grid[wi][dayIndex(s.startedAt)]++
  }
  return grid
}

/** Minutos que duró un entreno: de la primera a la última serie marcada (o inicio → fin). */
export function minutesOf(s: SessionDoc): number | null {
  const times = s.sets.filter((x) => x.done && x.doneAt).map((x) => x.doneAt!)
  const start = Math.min(s.startedAt, ...times)
  const end = s.finishedAt ?? (times.length ? Math.max(...times) : null)
  if (end === null || end <= start) return null
  const m = Math.round((end - start) / 60_000)
  return m > 0 && m < 6 * 60 ? m : null
}

export interface PersonOverview {
  profileId: string
  last: { date: number; dayName: string; minutes: number | null; sets: number; tramos: number } | null
  week: boolean[]
  streak: number
  last30: number
  prs30: number
  nextDay: string | null
  stalls: Stall[]
}

export function overview(sessions: SessionDoc[], profileId: string, routine: Routine | undefined, now = Date.now(), isCardio: IsCardio = noCardio): PersonOverview {
  const mine = realSessions(sessions).filter((s) => s.profileId === profileId)
  const l = mine[0]
  const lastDayId = l && routine?.days.some((d) => d.id === l.dayId) ? l.dayId : null
  return {
    profileId,
    last: l ? { date: l.startedAt, dayName: l.dayName, minutes: minutesOf(l), ...countDone(l, isCardio) } : null,
    week: weekDays(sessions, profileId, now),
    streak: streakWeeks(sessions, profileId, now),
    last30: mine.filter((s) => now - s.startedAt <= 30 * DAY).length,
    prs30: prEvents(sessions, isCardio).filter((e) => e.profileId === profileId && now - e.date <= 30 * DAY).length,
    nextDay: routine ? (routine.days.find((d) => d.id === nextDayId(routine, lastDayId))?.name ?? null) : null,
    stalls: stalls(sessions, profileId, undefined, isCardio, now),
  }
}

export interface PersonOnExercise {
  profileId: string
  history: ExerciseSession[]
  best: Best | null
  last: ExerciseSession | null
  /** Cambio del peso de la serie que decide en los últimos 30 días (o desde el primer entreno, si es más reciente). Null en cardio o si no lo ha hecho en ese tiempo. */
  change30: number | null
  /** Lo que la app le propondrá la próxima vez (null si el ejercicio no está en su rutina). */
  next: { sets: SetLite[]; increaseTo: number | null; afterBreak: boolean } | null
  inRoutine: boolean
}

export function onExercise(
  sessions: SessionDoc[],
  profileId: string,
  exerciseId: string,
  routine: Routine | undefined,
  weightIncrement: number,
  now = Date.now(),
  cardio = false,
): PersonOnExercise {
  const history = historyFor(sessions, profileId, exerciseId, cardio)
  const last = history.at(-1) ?? null
  // Se compara con cómo estaba al empezar esos 30 días: el último entreno anterior o, si no lo hay, el primero.
  const recent = history.filter((h) => now - h.date <= 30 * DAY)
  const start = recent.length ? (history[history.length - recent.length - 1] ?? recent[0]) : null
  const base = start === last ? null : start
  const re = routine?.days.flatMap((d) => d.exercises).find((e) => e.exercise === exerciseId)
  let next: PersonOnExercise['next'] = null
  if (re && cardio) {
    const p = planCardio(re.sets, cardioOf(re.cardio) ?? undefined, last ? last.sets.map((s, i) => ({ ...s, setIndex: s.setIndex ?? i, done: true })) : null)
    next = { sets: p.sets.map((v) => ({ weight: 0, reps: 0, ...v })), increaseTo: null, afterBreak: false }
  } else if (re) {
    const p = planSets(
      { sets: re.sets, reps: re.reps, weightIncrement, startWeight: re.startWeight, progressAt: re.progressAt, daysSinceLast: last ? (now - last.date) / DAY : undefined },
      // Con su posición real, como hace la app: si se saltaron la 2.ª, la 3.ª sigue siendo la 3.ª.
      last ? last.sets.map((s, i) => ({ weight: s.weight, reps: s.reps, setIndex: s.setIndex ?? i, done: true })) : null,
    )
    next = { sets: p.sets, increaseTo: p.increaseTo, afterBreak: p.afterBreak }
  }
  return {
    profileId,
    history,
    best: bestOf(history),
    last,
    change30: !cardio && last && base ? Math.round((last.ref.weight - base.ref.weight) * 100) / 100 : null,
    next,
    inRoutine: !!re,
  }
}

/**
 * Todas las series marcadas en CSV (una fila por serie), para abrirlo en Excel o donde sea.
 * Los datos de cardio van en las tres últimas columnas (y sus filas, sin peso ni repes).
 * Separador «;» y coma decimal: así Excel en español lo abre bien con doble clic.
 */
export function toCsv(sessions: SessionDoc[], nameOf: (profileId: string) => string, exName: (id: string, fallback: string) => string, isCardio: IsCardio = noCardio): string {
  const esc = (v: string) => {
    // Los nombres vienen de los documentos: con un apóstrofo delante, Excel no los ejecuta como fórmula.
    const s = /^\s*[=+\-@]|^[\t\r\n]/.test(v) ? `'${v}` : String(v)
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  // Las reglas no comprueban el interior de `sets`: lo que no sea un número sale vacío.
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? String(n).replace('.', ',') : '')
  const pad = (n: number) => String(n).padStart(2, '0')
  const date = (t: number) => {
    const d = new Date(t)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  const time = (t: number) => {
    const d = new Date(t)
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  const rows = [['Fecha', 'Hora', 'Persona', 'Día', 'Ejercicio', 'Serie', 'Peso (kg)', 'Repes', 'Minutos', 'Velocidad (km/h)', 'Inclinación (%)'].join(';')]
  // Sin los repetidos que quedan al cambiar un enlace.
  const sorted = [...realSessions(sessions)].sort((a, b) => a.startedAt - b.startedAt)
  for (const s of sorted) {
    const done = s.sets.filter((x) => x.done).sort((a, b) => a.exerciseId.localeCompare(b.exerciseId) || a.setIndex - b.setIndex)
    for (const x of done) {
      const c = isCardio(x.exerciseId) ? cardioOf(x) : null
      const data = isCardio(x.exerciseId) ? ['', '', num(c?.minutes), num(c?.speed), num(c?.incline)] : [num(x.weight), num(x.reps), '', '', '']
      rows.push([date(s.startedAt), time(s.startedAt), esc(nameOf(s.profileId)), esc(s.dayName), esc(exName(x.exerciseId, x.exerciseName)), num(x.setIndex + 1), ...data].join(';'))
    }
  }
  return '\ufeff' + rows.join('\r\n') + '\r\n'
}
