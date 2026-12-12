import { useMemo, useState } from 'react'
import { profiles } from '../content'
import { fmtKg } from '../logic/format'
import { relativeDay } from '../logic/dates'
import type { SessionDoc } from '../sync/types'
import { ProgressChart } from './Chart'
import { groupByExercise, progressByExercise, realSessions, summarize } from './logic'

const nameOf = (id: string) => profiles.find((p) => p.id === id)?.name ?? id
const fullDate = (t: number) => new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const time = (t: number) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })

export function TrainingTab({ sessions, onReload }: { sessions: SessionDoc[]; onReload: () => void }) {
  const [who, setWho] = useState<string>(profiles[0]?.id ?? '')
  const [open, setOpen] = useState<string | null>(null)
  const [limit, setLimit] = useState(10)
  const summary = useMemo(() => summarize(sessions, profiles.map((p) => p.id)), [sessions])
  const progress = useMemo(() => progressByExercise(sessions, who), [sessions, who])
  const list = useMemo(() => realSessions(sessions).filter((s) => s.profileId === who), [sessions, who])

  return (
    <div className="stack">
      <section className="tiles" aria-label="Resumen">
        {summary.map((s) => (
          <button key={s.profileId} type="button" className={`tile ${who === s.profileId ? 'tile--on' : ''}`} aria-pressed={who === s.profileId} onClick={() => setWho(s.profileId)}>
            <span className="tile__name">{nameOf(s.profileId)}</span>
            <span className="tile__big">{s.lastAt ? relativeDay(s.lastAt) : 'Sin entrenos'}</span>
            <span className="tile__sub">
              {s.last30} {s.last30 === 1 ? 'entreno' : 'entrenos'} en 30 días · {s.total} en total
            </span>
          </button>
        ))}
        <button type="button" className="btn btn--ghost tiles__reload" onClick={onReload}>
          Actualizar
        </button>
      </section>

      <section className="panel">
        <header className="panel__head">
          <h2>Evolución de {nameOf(who)}</h2>
          <p className="muted">Peso de la 2.ª serie en cada entreno: es la que decide si toca subir.</p>
        </header>
        {progress.size === 0 ? (
          <p className="empty">Aún no hay entrenos de {nameOf(who)}. Aparecerán aquí cuando use la app con su enlace personal.</p>
        ) : (
          <div className="charts">
            {[...progress.entries()].map(([id, p]) => (
              <ProgressChart key={id} title={p.name} points={p.points} />
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <header className="panel__head">
          <h2>Entrenos de {nameOf(who)}</h2>
        </header>
        {list.length === 0 ? (
          <p className="empty">Nada por aquí todavía.</p>
        ) : (
          <ul className="sessions">
            {list.slice(0, limit).map((s) => {
              const key = `${s.profileId}-${s.startedAt}`
              const groups = groupByExercise(s)
              const done = s.sets.filter((x) => x.done).length
              const isOpen = open === key
              return (
                <li key={key} className="session">
                  <button type="button" className="session__head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)}>
                    <span className="session__date">{fullDate(s.startedAt)}</span>
                    <span className="session__day">{s.dayName}</span>
                    <span className="muted">
                      {done} series · {time(s.startedAt)}
                      {s.finishedAt ? `–${time(s.finishedAt)}` : ' (sin terminar)'}
                    </span>
                    <span className="session__chev" aria-hidden>
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && (
                    <table className="sets-table">
                      <thead>
                        <tr>
                          <th scope="col">Ejercicio</th>
                          <th scope="col">Series (kg × repes)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groups.map((g) => (
                          <tr key={g.exerciseId}>
                            <th scope="row">{g.exerciseName}</th>
                            <td>
                              {g.sets.map((x) => (
                                <span key={x.setIndex} className={`chip ${x.done ? '' : 'chip--off'}`}>
                                  {fmtKg(x.weight)} × {x.reps}
                                  {!x.done && ' (no hecha)'}
                                </span>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {list.length > limit && (
          <button type="button" className="btn btn--ghost more" onClick={() => setLimit((l) => l + 20)}>
            Ver más ({list.length - limit})
          </button>
        )}
      </section>
    </div>
  )
}
