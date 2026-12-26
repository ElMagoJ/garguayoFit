/** Resumen: de un vistazo, cómo va cada uno, quién está yendo, récords recientes y qué conviene revisar. */
import { useMemo } from 'react'
import { dayKey, relativeDay } from '../logic/dates'
import { fmtKg } from '../logic/format'
import type { SessionDoc } from '../sync/types'
import { isCardioId, type Family } from './family'
import { GymChanges } from './GymChanges'
import { countText } from './logic'
import { activity, addDays, colorOf, overview, prEvents, toCsv, weekStart, type PersonOverview } from './insights'

const DAY = 86_400_000
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const WEEKDAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const dayMonth = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
const set = (w: number, r: number) => `${fmtKg(w)} kg × ${r}`

interface Props {
  sessions: SessionDoc[]
  family: Family
  onOpenExercise: (exerciseId: string) => void
  onOpenPerson: (profileId: string) => void
  /** Momento de los datos (cuando se pidieron). */
  now: number
  onApplyChange: (profileId: string, dayId: string, add: string, replace: string | null) => Promise<void>
}

export function OverviewTab({ sessions, family, onOpenExercise, onOpenPerson, now, onApplyChange }: Props) {
  const people = family.people
  const cards = useMemo(() => people.map((p) => overview(sessions, p.id, family.routineOf(p.id), now, isCardioId)), [sessions, people, family, now])
  const prs = useMemo(() => prEvents(sessions, isCardioId).filter((e) => people.some((p) => p.id === e.profileId)).slice(0, 8), [sessions, people])
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? id

  const alerts = cards.flatMap((c) => {
    const out: { key: string; who: string; text: string; exerciseId?: string }[] = []
    if (c.last && now - c.last.date > 7 * DAY) out.push({ key: `${c.profileId}-idle`, who: c.profileId, text: `Lleva ${Math.floor((now - c.last.date) / DAY)} días sin entrenar.` })
    for (const s of c.stalls)
      out.push({
        key: `${c.profileId}-${s.exerciseId}`,
        who: c.profileId,
        exerciseId: s.exerciseId,
        text: `${s.sessions} entrenos seguidos con ${fmtKg(s.weight)} kg en ${family.exName(s.exerciseId, s.exerciseName)}.`,
      })
    return out
  })

  const anyData = cards.some((c) => c.last)

  return (
    <div className="stack">
      <section className="fam" aria-label="Cómo va cada uno">
        {cards.map((c) => (
          <PersonCard key={c.profileId} c={c} name={nameOf(c.profileId)} now={now} onOpen={() => onOpenPerson(c.profileId)} />
        ))}
      </section>

      <GymChanges sessions={sessions} family={family} now={now} onApply={onApplyChange} />

      {!anyData && (
        <p className="empty">
          Todavía no ha llegado ningún entreno. En cuanto alguien marque una serie con su enlace personal, aparecerá aquí (el panel se actualiza solo).
        </p>
      )}

      <section className="panel">
        <header className="panel__head">
          <h2>Quién está yendo</h2>
          <p className="muted">Las últimas 12 semanas. Cada bloque es una semana, de lunes a domingo; cada casilla de color, un día con entreno.</p>
        </header>
        <div className="heat">
          {people.map((p, i) => (
            <Heat key={p.id} name={p.name} color={colorOf(p.id)} grid={activity(sessions, p.id, now)} now={now} labels={i === 0} />
          ))}
        </div>
      </section>

      <div className="two">
        <section className="panel">
          <header className="panel__head">
            <h2>Récords recientes</h2>
            <p className="muted">Cada vez que alguien levanta más peso que nunca en un ejercicio.</p>
          </header>
          {prs.length === 0 ? (
            <p className="empty">Sin récords todavía: salen a partir del segundo entreno de cada ejercicio.</p>
          ) : (
            <ul className="feed">
              {prs.map((e) => (
                <li key={`${e.profileId}-${e.exerciseId}-${e.date}`}>
                  <button type="button" className="feed__row" onClick={() => onOpenExercise(e.exerciseId)}>
                    <span className="who-dot" style={{ background: colorOf(e.profileId) }} aria-hidden />
                    <span className="feed__main">
                      <span className="feed__title">{family.exName(e.exerciseId, e.exerciseName)}</span>
                      <span className="feed__sub">
                        {nameOf(e.profileId)}: {set(e.from.weight, e.from.reps)} → <strong className="up">{set(e.to.weight, e.to.reps)}</strong>
                      </span>
                    </span>
                    <span className="muted small">{relativeDay(e.date, now)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <header className="panel__head">
            <h2>Para revisar</h2>
            <p className="muted">Quien lleva tiempo sin ir y ejercicios en los que no sube de peso. Puede tocar cambiar el rango o el ejercicio.</p>
          </header>
          {alerts.length === 0 ? (
            <p className="empty">Nada que revisar. Todo en marcha.</p>
          ) : (
            <ul className="feed">
              {alerts.map((a) => (
                <li key={a.key}>
                  <button type="button" className="feed__row" onClick={() => (a.exerciseId ? onOpenExercise(a.exerciseId) : onOpenPerson(a.who))}>
                    <span className="who-dot" style={{ background: colorOf(a.who) }} aria-hidden />
                    <span className="feed__main">
                      <strong>{nameOf(a.who)}</strong>
                      <span className="feed__sub">{a.text}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="export">
        <button type="button" className="btn btn--ghost btn--small" onClick={() => download(sessions.filter((s) => people.some((p) => p.id === s.profileId)))}>
          Descargar todos los entrenos (CSV)
        </button>
        <span className="muted small">Una fila por serie (o tramo de cardio). Se abre con Excel.</span>
      </p>
    </div>
  )

  function download(list: SessionDoc[]) {
    const csv = toCsv(list, nameOf, family.exName, isCardioId)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `garguayofit-entrenos-${dayKey(Date.now())}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
}

function PersonCard({ c, name, now, onOpen }: { c: PersonOverview; name: string; now: number; onOpen: () => void }) {
  const today = (new Date(now).getDay() + 6) % 7
  return (
    <article className="pcard" style={{ '--who': colorOf(c.profileId) } as React.CSSProperties}>
      <header className="pcard__head">
        <h2>{name}</h2>
        <button type="button" className="btn btn--ghost btn--small" onClick={onOpen}>
          Ver entrenos
        </button>
      </header>
      {c.last ? (
        <>
          <p className="pcard__big">{relativeDay(c.last.date, now)}</p>
          <p className="pcard__sub">
            {c.last.dayName} · {countText(c.last)}{c.last.minutes ? ` · ${c.last.minutes} min` : ''}
          </p>
        </>
      ) : (
        <>
          <p className="pcard__big pcard__big--off">Sin entrenos</p>
          <p className="pcard__sub">Aún no ha usado su enlace.</p>
        </>
      )}
      <ol className="week" aria-label="Esta semana">
        {c.week.map((on, i) => (
          <li key={i} className={`week__d ${on ? 'week__d--on' : ''} ${i === today ? 'week__d--today' : ''}`} title={`${WEEKDAY_NAMES[i]}: ${on ? 'entrenó' : 'no'}`}>
            {WEEKDAYS[i]}
          </li>
        ))}
      </ol>
      <dl className="pcard__stats">
        <div title="Semanas seguidas yendo al menos un día">
          <dt>Semanas seguidas</dt>
          <dd>{c.streak}</dd>
        </div>
        <div title="Entrenos en los últimos 30 días">
          <dt>Entrenos en 30 días</dt>
          <dd>{c.last30}</dd>
        </div>
        <div title="Veces que ha levantado más peso que nunca en algún ejercicio, en los últimos 30 días">
          <dt>Récords en 30 días</dt>
          <dd>{c.prs30}</dd>
        </div>
      </dl>
      {c.nextDay && (
        <p className="pcard__next">
          Le toca <strong>{c.nextDay}</strong>
        </p>
      )}
    </article>
  )
}

function Heat({ name, color, grid, now, labels }: { name: string; color: string; grid: number[][]; now: number; labels?: boolean }) {
  const first = addDays(weekStart(now), -(grid.length - 1) * 7)
  const total = grid.flat().reduce((a, b) => a + b, 0)
  return (
    <div className="heat__row">
      <span className="heat__name">{name}</span>
      <div className="heat__weeks" role="img" aria-label={`${name}: ${total} entrenos en 12 semanas`}>
        {grid.map((week, wi) => {
          const ws = addDays(first, wi * 7)
          return (
            <div key={wi} className="heat__week">
              {labels && <span className="heat__label">{dayMonth(ws)}</span>}
              <div className="heat__days">
                {week.map((n, di) => {
                  const t = addDays(ws, di)
                  return (
                    <span
                      key={di}
                      className={`heat__c ${t > now ? 'heat__c--future' : ''}`}
                      style={n ? { background: color } : undefined}
                      title={`${WEEKDAY_NAMES[di]} ${dayMonth(t)}${n ? `: ${n === 1 ? 'entrenó' : `${n} entrenos`}` : ''}`}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <span className="heat__total">
        {total} <small>{total === 1 ? 'entreno' : 'entrenos'}</small>
      </span>
    </div>
  )
}
