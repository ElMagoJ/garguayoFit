import { cardioMinutes } from './cardio'
import { roundKg } from './format'
import { planSets, type LoggedSet, type PlanInput } from './progression'

/**
 * Qué ha mejorado hoy respecto a la última vez, ejercicio a ejercicio.
 * Se compara con la última sesión en la que se hizo ese ejercicio (no con la última sesión a secas).
 */
export type Win =
  /** Más peso que nunca… que la última vez: el peso más alto de hoy supera al de la última vez. */
  | { kind: 'weight'; exerciseId: string; from: number; to: number }
  /** Mismo peso máximo, pero más repes con él, comparando serie a serie (1.ª con 1.ª, 2.ª con 2.ª…). */
  | { kind: 'reps'; exerciseId: string; weight: number; extra: number }
  /** Ejercicio sin peso (o a 0 kg): más repes, serie a serie. */
  | { kind: 'bodyReps'; exerciseId: string; extra: number }
  /** Hoy se ha ganado subir de peso la próxima vez (regla de la 2.ª serie). */
  | { kind: 'nextUp'; exerciseId: string; to: number }
  /** Primera vez que se apunta este ejercicio. */
  | { kind: 'first'; exerciseId: string }
  /** Cardio: más minutos en total que la última vez. */
  | { kind: 'cardioMinutes'; exerciseId: string; extra: number }

export interface ExerciseResult {
  exerciseId: string
  /** Cardio: no tiene peso ni repes, así que no entra en series, kilos ni comparaciones de fuerza. */
  cardio?: boolean
  plan: PlanInput
  today: LoggedSet[]
  previous: LoggedSet[] | null
}

export interface SessionReport {
  wins: Win[]
  /** Series y veces marcadas hoy (solo fuerza). */
  sets: number
  reps: number
  /** Kilos movidos hoy (peso × veces), y los de la última vez en los mismos ejercicios. */
  volume: number
  previousVolume: number | null
  /** Kilos de hoy solo en los ejercicios que se pueden comparar (para restar con previousVolume). */
  comparedVolume: number
  /** Ejercicios de fuerza en los que hoy se ha hecho algo. */
  exercises: number
  /** Ejercicios hechos hoy que ya tenían una vez anterior con la que comparar. */
  compared: number
  /** Minutos de cardio marcados hoy. */
  cardioMinutes: number
  /** ¿Algún cardio de hoy ya se había hecho antes? Entonces no es su primer entreno. */
  cardioCompared: boolean
}

const doneOf = (sets: LoggedSet[] | null) => (sets ?? []).filter((s) => s.done)
const volumeOf = (sets: LoggedSet[]) => roundKg(sets.reduce((t, s) => t + s.weight * s.reps, 0))
const repsOf = (sets: LoggedSet[]) => sets.reduce((t, s) => t + s.reps, 0)

/**
 * Repes de más hoy en las series que se hicieron las dos veces (misma posición y peso).
 * Así una serie que la última vez se saltaron, o una serie de más hoy, no infla la mejora.
 */
function extraReps(today: LoggedSet[], prev: LoggedSet[], weight: number, prevWeight: number): number {
  let extra = 0
  for (const p of prev) {
    if (p.weight !== prevWeight) continue
    const t = today.find((x) => x.setIndex === p.setIndex && x.weight === weight)
    if (t) extra += t.reps - p.reps
  }
  return extra
}

export function sessionReport(results: ExerciseResult[]): SessionReport {
  const wins: Win[] = []
  let sets = 0
  let reps = 0
  let volume = 0
  let previousVolume = 0
  let comparedVolume = 0
  let exercises = 0
  let compared = 0
  let cardio = 0
  let cardioCompared = false

  for (const r of results) {
    const today = doneOf(r.today)
    if (today.length === 0) continue
    if (r.cardio) {
      const now = cardioMinutes(today)
      const before = cardioMinutes(r.previous)
      cardio += now
      if (before > 0) cardioCompared = true
      if (before === 0) wins.push({ kind: 'first', exerciseId: r.exerciseId })
      else if (now > before) wins.push({ kind: 'cardioMinutes', exerciseId: r.exerciseId, extra: roundKg(now - before) })
      continue
    }
    exercises++
    sets += today.length
    reps += repsOf(today)
    volume += volumeOf(today)

    const prev = doneOf(r.previous)
    if (prev.length === 0) {
      wins.push({ kind: 'first', exerciseId: r.exerciseId })
    } else {
      compared++
      previousVolume += volumeOf(prev)
      comparedVolume += volumeOf(today)
      const top = Math.max(...today.map((s) => s.weight))
      const prevTop = Math.max(...prev.map((s) => s.weight))
      if (top === 0 && prevTop === 0) {
        const extra = extraReps(today, prev, 0, 0)
        if (extra > 0) wins.push({ kind: 'bodyReps', exerciseId: r.exerciseId, extra })
      } else if (top > prevTop) {
        wins.push({ kind: 'weight', exerciseId: r.exerciseId, from: prevTop, to: top })
      } else if (top === prevTop) {
        const extra = extraReps(today, prev, top, prevTop)
        if (extra > 0) wins.push({ kind: 'reps', exerciseId: r.exerciseId, weight: top, extra })
      }
    }

    const next = planSets(r.plan, today)
    if (next.increaseTo != null) wins.push({ kind: 'nextUp', exerciseId: r.exerciseId, to: next.increaseTo })
  }

  return {
    wins,
    sets,
    reps,
    volume: roundKg(volume),
    previousVolume: compared > 0 ? roundKg(previousVolume) : null,
    comparedVolume: roundKg(comparedVolume),
    exercises,
    compared,
    cardioMinutes: roundKg(cardio),
    cardioCompared,
  }
}

/** Cuántas mejoras de fuerza hay (la primera vez no cuenta como mejora, y el cardio va aparte). */
export const improvementCount = (r: SessionReport) => r.wins.filter((w) => w.kind === 'weight' || w.kind === 'reps' || w.kind === 'bodyReps').length

/**
 * Frase de ánimo según cómo ha ido. `seed` hace que la frase sea estable para una misma sesión
 * (no cambia al volver a abrir la pantalla) pero varíe entre sesiones.
 */
export function cheer(r: SessionReport, seed: number, firstEver = true): { title: string; line: string } {
  const pick = (list: string[]) => list[Math.abs(Math.floor(seed)) % list.length]
  const better = improvementCount(r)
  const ups = r.wins.filter((w) => w.kind === 'nextUp').length
  const moreCardio = r.wins.some((w) => w.kind === 'cardioMinutes')

  if (r.exercises === 0 && r.cardioMinutes > 0) {
    return {
      title: 'Cardio hecho',
      line: pick(['Moverse también cuenta. Hoy has sumado.', 'Hecho. Cada rato andando suma.', 'Un día más en marcha. Muy bien.']),
    }
  }
  if (r.compared === 0 && !r.cardioCompared && !firstEver) {
    return {
      title: 'Ejercicios nuevos apuntados',
      line: pick(['La próxima vez la app te dirá qué peso poner en estos también.', 'Ya tienes tu punto de partida en los ejercicios de hoy.']),
    }
  }
  if (r.compared === 0 && !r.cardioCompared) {
    return {
      title: 'Primer entreno apuntado',
      line: pick([
        'Hoy has puesto la primera marca. A partir de aquí, cada semana se nota.',
        'Ya tienes tu punto de partida. La próxima vez la app te dirá qué peso poner.',
        'Lo más difícil era empezar, y ya está hecho.',
      ]),
    }
  }
  if (better >= 3 || (better >= 1 && better === r.compared)) {
    return {
      title: 'Día de récords',
      line: pick([
        'Más fuerte que la última vez. Eso es progresar.',
        better >= 3 ? 'Hoy has dado un paso adelante en varios ejercicios. Muy bien.' : 'Hoy has dado un paso adelante. Muy bien.',
        'Has superado tu última vez. Así se nota el trabajo de las semanas.',
      ]),
    }
  }
  if (better >= 1 || moreCardio) {
    return {
      title: 'Vas a más',
      line: pick([
        'Hoy has superado tu última vez. Poco a poco, pero sin parar.',
        'Cada mejora pequeña suma. Hoy has sumado.',
        'Un poco más que la última vez: justo así se hace.',
      ]),
    }
  }
  if (ups >= 1) {
    return {
      title: 'Toca subir',
      line: pick([
        'Hoy has llegado a lo que tocaba. La próxima vez, un poco más de peso.',
        'Has cumplido. La próxima vez la app te subirá el peso.',
      ]),
    }
  }
  return {
    title: 'Entreno cumplido',
    line: pick([
      'Mantener también es avanzar: hoy has sumado constancia.',
      'No todos los días son de récord. Venir y hacerlo es lo que cuenta.',
      'Hecho. La constancia es lo que trae los resultados.',
    ]),
  }
}
