import { InstallCard } from '../pwa/InstallCard'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Settings, TrendingUp } from 'lucide-react'
import { getExercise } from '../content'
import { db, dayOf, planFor, sessionExercises } from '../db/repo'
import type { SessionRow } from '../db/schema'
import { cardioOf, fmtCardio, isCardio } from '../logic/cardio'
import type { Profile, Routine } from '../logic/contentSchema'
import { shortAgo } from '../logic/dates'
import { fmtKg } from '../logic/format'

interface Props {
  profile: Profile
  routine: Routine
  session: SessionRow
  onStart: () => void
  onSettings: () => void
}

const shortName = (id: string) => (getExercise(id)?.name ?? id).replace(/^\[Ejemplo\]\s*/, '').split(':')[0]

const greeting = (h: number) => (h < 6 ? 'Hola' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches')

/**
 * Inicio: qué toca hoy, cuándo fue el último entreno y un botón grande para empezar.
 * Solo sale si el entreno de hoy aún no tiene ninguna serie marcada; si ya se empezó, la app
 * entra directa al ejercicio pendiente.
 */
export function HomeScreen({ profile, routine, session: initial, onStart, onSettings }: Props) {
  // En vivo: si hoy se cambió algún ejercicio, aquí sale la lista ya cambiada.
  const session = useLiveQuery(() => db.sessions.get(initial.id!), [initial.id]) ?? initial
  const day = { ...dayOf(routine, session.dayId), exercises: sessionExercises(session, routine) }

  const last = useLiveQuery(async () => {
    const rows = await db.sessions.where('[profileId+startedAt]').between([profile.id, 0], [profile.id, Infinity]).reverse().toArray()
    const s = rows.find((r) => r.finishedAt !== null && r.id !== session.id)
    return s ? { when: shortAgo(s.finishedAt!), day: routine.days.find((d) => d.id === s.dayId)?.name ?? null } : null
  }, [profile.id, session.id, routine])

  // Lo que propone la app hoy (si sube de peso, o los minutos de cinta), para verlo antes de empezar.
  const plans = useLiveQuery(
    async () => Object.fromEntries(await Promise.all(day.exercises.map(async (e) => [e.exercise, await planFor(session, e.exercise)] as const))),
    [session.id, session.exercises?.join('|'), routine],
  )

  // El cardio no va por series.
  const sets = day.exercises.reduce((t, e) => t + (isCardio(getExercise(e.exercise)) ? 0 : e.sets), 0)

  return (
    <main className="screen home">
      <header className="topbar">
        <img className="home__logo" src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="" width={48} height={48} />
        <div className="topbar__title" />
        <button type="button" className="icon-btn" onClick={onSettings} aria-label="Ajustes">
          <Settings size={30} strokeWidth={2.25} />
        </button>
      </header>

      <section className="home__hero">
        <p className="home__hello">
          {greeting(new Date().getHours())}, {profile.name}
        </p>
        <p className="home__label">Hoy toca</p>
        <h1 className="home__day">{day.name}</h1>
        <p className="home__meta">
          {day.exercises.length} {day.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}
          {sets > 0 && ` y ${sets} ${sets === 1 ? 'serie' : 'series'}`}
        </p>
        {last !== undefined && (
          <p className="home__last">{last ? `Último entreno: ${last.when}${last.day ? `, ${last.day}` : ''}` : 'Es tu primer entreno con la app'}</p>
        )}
      </section>

      {routine.sample && <p className="sample-tag">Rutina de ejemplo (datos de prueba)</p>}

      <ol className="home__list card">
        {day.exercises.map((e) => {
          const plan = plans?.[e.exercise]
          const up = plan?.increaseTo
          return (
            <li key={e.exercise} className="home__ex">
              <span className="home__ex-name">{shortName(e.exercise)}</span>
              {isCardio(getExercise(e.exercise)) ? (
                // Una línea por tramo; mientras se lee el plan, el hueco ya está reservado.
                Array.from({ length: e.sets }, (_, k) => {
                  const v = cardioOf(plan?.sets[k])
                  return (
                    <span key={k} className="home__ex-meta">
                      {v ? fmtCardio(v) : '\u00a0'}
                    </span>
                  )
                })
              ) : (
                <span className="home__ex-meta">
                  {e.sets} {e.sets === 1 ? 'serie' : 'series'} de {e.reps[0]} a {e.reps[1]} repes
                </span>
              )}
              {up != null && (
                <span className="home__ex-up">
                  <TrendingUp size={20} strokeWidth={2.5} aria-hidden />
                  Hoy sube a {fmtKg(up)}&nbsp;kg
                </span>
              )}
            </li>
          )
        })}
      </ol>

      <InstallCard dismissible />

      <button type="button" className="link-btn home__other" onClick={onSettings}>
        Hoy prefiero hacer otro día
      </button>

      <nav className="bottombar bottombar--single" aria-label="Empezar">
        <button type="button" className="btn btn--primary btn--xl" onClick={onStart}>
          Empezar
          <ChevronRight size={34} strokeWidth={2.75} aria-hidden />
        </button>
      </nav>
    </main>
  )
}
