/** Por ejercicio: eliges uno (p. ej. el press inclinado) y ves a todos a la vez: mejor serie, último entreno, evolución y lo que toca. */
import { useMemo, useState } from 'react'
import { cardioOf, fmtCardio, fmtNum, isCardio } from '../logic/cardio'
import { shortAgo } from '../logic/dates'
import { fmtKg } from '../logic/format'
import type { SessionDoc } from '../sync/types'
import { norm } from './catalogUtils'
import { isCardioId, type Family } from './family'
import { colorOf, exercisesSeen, historyFor, onExercise, type PersonOnExercise, type SetLite } from './insights'
import { MultiChart } from './MultiChart'

const dayMonth = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
const longDate = (t: number) => new Date(t).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' })
const tramo = (s: SetLite) => {
  const c = cardioOf(s)
  return c ? fmtCardio(c) : 'Sin datos'
}
const set = (w: number, r: number, hasWeight = true) => (hasWeight ? `${fmtKg(w)} kg × ${r}` : `${r} repes`)
/** "30 kg × 10 · 9 · 9" si todas van con el mismo peso; si no, serie a serie. */
function planText(sets: { weight: number; reps: number }[], hasWeight: boolean) {
  if (!hasWeight) return `${sets.map((s) => s.reps).join(' · ')} repes`
  if (sets.every((s) => s.weight === sets[0].weight)) return `${fmtKg(sets[0].weight)} kg × ${sets.map((s) => s.reps).join(' · ')}`
  return sets.map((s) => set(s.weight, s.reps)).join(' · ')
}

interface Props {
  sessions: SessionDoc[]
  family: Family
  selected: string | null
  onSelect: (exerciseId: string) => void
  now: number
}

interface Group {
  title: string
  items: { id: string; name: string; who: string[] }[]
}

export function ExerciseBoard({ sessions, family, selected, onSelect, now }: Props) {
  const [q, setQ] = useState('')
  const people = family.people

  // Lista: los días de las rutinas (en orden) y, aparte, lo que se hizo y ya no está en ninguna rutina.
  const groups = useMemo<Group[]>(() => {
    const seen = exercisesSeen(sessions.filter((s) => people.some((p) => p.id === s.profileId)))
    const whoDid = (id: string) => people.filter((p) => historyFor(sessions, p.id, id, isCardioId(id)).length > 0).map((p) => p.id)
    const byDay = new Map<string, string[]>()
    const placed = new Set<string>()
    for (const p of people)
      for (const d of family.routineOf(p.id)?.days ?? []) {
        const list = byDay.get(d.name) ?? []
        for (const e of d.exercises)
          if (!list.includes(e.exercise)) {
            list.push(e.exercise)
            placed.add(e.exercise)
          }
        byDay.set(d.name, list)
      }
    const out: Group[] = [...byDay.entries()].map(([title, ids]) => ({ title, items: ids.map((id) => ({ id, name: family.exName(id, seen.get(id)), who: whoDid(id) })) }))
    const rest = [...seen.keys()].filter((id) => !placed.has(id))
    if (rest.length) out.push({ title: 'Fuera de las rutinas', items: rest.map((id) => ({ id, name: family.exName(id, seen.get(id)), who: whoDid(id) })) })
    return out
  }, [sessions, people, family])

  const flat = groups.flatMap((g) => g.items)
  const current = selected && flat.some((i) => i.id === selected) ? selected : (flat.find((i) => i.who.length > 0)?.id ?? flat[0]?.id ?? null)
  const needle = norm(q.trim())
  const filtered = needle ? groups.map((g) => ({ ...g, items: g.items.filter((i) => norm(i.name).includes(needle)) })).filter((g) => g.items.length) : groups

  return (
    <div className="board">
      <aside className="board__side panel" aria-label="Ejercicios">
        <input className="search" type="search" placeholder="Buscar ejercicio…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
        {filtered.length === 0 && <p className="muted small">Ningún ejercicio con ese nombre.</p>}
        {filtered.map((g) => (
          <div key={g.title} className="exlist">
            <h3 className="exlist__h">{g.title}</h3>
            <ul>
              {g.items.map((i) => (
                <li key={i.id}>
                  <button type="button" className={`exlist__btn ${i.id === current ? 'exlist__btn--on' : ''}`} aria-current={i.id === current ? 'true' : undefined} onClick={() => onSelect(i.id)}>
                    <span className="exlist__name">{i.name}</span>
                    <span className="exlist__who" aria-label={i.who.length ? `Lo han hecho: ${i.who.length}` : 'Nadie todavía'}>
                      {i.who.map((w) => (
                        <span key={w} className="who-dot who-dot--sm" style={{ background: colorOf(w) }} />
                      ))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>

      <section className="board__main">{current ? <Detail key={current} id={current} sessions={sessions} family={family} now={now} /> : <p className="empty">Aún no hay ejercicios en las rutinas.</p>}</section>
    </div>
  )
}

function Detail({ id, sessions, family, now }: { id: string; sessions: SessionDoc[]; family: Family; now: number }) {
  const ex = family.exercise(id)
  const cardio = isCardio(ex)
  const hasWeight = !cardio && (ex?.weightIncrement ?? 1) > 0
  const name = family.exName(id, exercisesSeen(sessions).get(id))
  const rows = family.people.map((p) => ({ p, d: onExercise(sessions, p.id, id, family.routineOf(p.id), ex?.weightIncrement ?? 0, now, cardio) }))
  const facts = [ex?.accessory, ex?.pulleyHeight && `Polea: ${ex.pulleyHeight.toLowerCase()}`, ex && (cardio ? 'Cardio' : ex.weightIncrement > 0 ? `Sube de ${fmtKg(ex.weightIncrement)} en ${fmtKg(ex.weightIncrement)} kg` : 'Sin peso')].filter(Boolean)
  const log = rows
    .flatMap(({ p, d }) => d.history.map((h) => ({ who: p, h })))
    .sort((a, b) => b.h.date - a.h.date)
  const [limit, setLimit] = useState(12)

  return (
    <div className="stack">
      <header className="detail__head">
        <h1>{name}</h1>
        {facts.length > 0 && <p className="muted">{facts.join(' · ')}</p>}
      </header>

      <section className="panel panel--flush">
        <table className="cmpt">
          <thead>
            <tr>
              <th scope="col">Quién</th>
              <th scope="col">{cardio ? 'Día con más minutos' : 'Mejor serie'}</th>
              <th scope="col">Último entreno</th>
              {hasWeight && <th scope="col">30 días</th>}
              <th scope="col">Entrenos</th>
              <th scope="col">La próxima vez</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, d }) => (
              <PersonRow key={p.id} name={p.name} color={colorOf(p.id)} d={d} cardio={cardio} hasWeight={hasWeight} now={now} />
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        {rows.some(({ d }) => d.history.length > 0) ? (
          <>
            <MultiChart
              title={cardio ? 'Minutos en total cada día' : hasWeight ? 'Peso de la serie que decide (la 2.ª hecha)' : 'Repes de la serie que decide'}
              series={rows.map(({ p, d }) => ({
                id: p.id,
                name: p.name,
                color: colorOf(p.id),
                points: cardio ? d.history.map((h) => ({ ...h, ref: { weight: h.ref.minutes ?? 0, reps: 0 } })) : hasWeight ? d.history : d.history.map((h) => ({ ...h, ref: { weight: h.ref.reps, reps: h.ref.reps } })),
              }))}
              {...(cardio ? { unit: 'min', setText: (s: SetLite, i: number) => `Tramo ${i + 1}: ${tramo(s)}` } : hasWeight ? {} : { unit: 'repes', setText: (s: SetLite, i: number) => `Serie ${i + 1}: ${s.reps} repes` })}
            />
            <p className="muted small chart-note">Pasa el ratón por un punto para ver {cardio ? 'todos los tramos' : 'todas las series'} de ese día.</p>
          </>
        ) : (
          <p className="empty">Nadie lo ha hecho todavía. Cuando lo hagan, aquí verás cómo evoluciona cada uno.</p>
        )}
      </section>

      {log.length > 0 && (
        <section className="panel">
          <header className="panel__head">
            <h2>Historial</h2>
          </header>
          <table className="sets-table log">
            <thead>
              <tr>
                <th scope="col">Día</th>
                <th scope="col">Quién</th>
                <th scope="col">{cardio ? 'Tramos' : 'Series'}</th>
              </tr>
            </thead>
            <tbody>
              {log.slice(0, limit).map(({ who, h }) => (
                <tr key={`${who.id}-${h.date}`}>
                  <td className="nowrap">{longDate(h.date)}</td>
                  <td className="nowrap">
                    <span className="who-dot who-dot--sm" style={{ background: colorOf(who.id) }} aria-hidden /> {who.name}
                  </td>
                  <td>
                    {h.sets.map((s, i) => (
                      <span key={i} className={`chip ${s === h.ref ? 'chip--ref' : ''}`} title={s === h.ref ? 'La serie que decide' : undefined}>
                        {cardio ? tramo(s) : set(s.weight, s.reps, hasWeight)}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {log.length > limit && (
            <button type="button" className="btn btn--ghost more" onClick={() => setLimit((l) => l + 30)}>
              Ver más ({log.length - limit})
            </button>
          )}
        </section>
      )}
    </div>
  )
}

function PersonRow({ name, color, d, cardio, hasWeight, now }: { name: string; color: string; d: PersonOnExercise; cardio: boolean; hasWeight: boolean; now: number }) {
  const next = d.next && cardio ? (
    <span className="chips">
      {d.next.sets.map((s, i) => (
        <span key={i} className="chip">
          {tramo(s)}
        </span>
      ))}
    </span>
  ) : d.next && (
    <span className={`nextval ${d.next.increaseTo != null ? 'nextval--up' : ''}`}>
      {d.next.increaseTo != null && <span className="nextval__tag">Sube</span>}
      {d.next.afterBreak && <span className="nextval__tag nextval__tag--quiet">Tras el descanso</span>}
      {planText(d.next.sets, hasWeight)}
    </span>
  )
  return (
    <tr style={{ '--who': color } as React.CSSProperties}>
      <th scope="row" className="cmpt__who">
        <span className="who-dot" style={{ background: color }} aria-hidden /> {name}
      </th>
      {!d.last ? (
        <>
          <td colSpan={hasWeight ? 4 : 3} className="muted">
            {d.inRoutine ? 'Aún no lo ha hecho.' : 'No está en su rutina.'}
          </td>
          <td>{next ?? <span className="muted">—</span>}</td>
        </>
      ) : (
        <>
          <td>
            <span className="cmpt__big">{cardio ? `${fmtNum(d.best!.minutes ?? 0)} min` : set(d.best!.weight, d.best!.reps, hasWeight)}</span>
            <span className="cmpt__when">{dayMonth(d.best!.date)}</span>
          </td>
          <td>
            <span className="chips">
              {d.last.sets.map((st, i) => (
                <span key={i} className={`chip ${st === d.last!.ref ? 'chip--ref' : ''}`} title={st === d.last!.ref ? 'La serie que decide' : undefined}>
                  {cardio ? tramo(st) : set(st.weight, st.reps, hasWeight)}
                </span>
              ))}
            </span>
            <span className="cmpt__when">{shortAgo(d.last.date, now)}</span>
          </td>
          {hasWeight && (
            <td className={`nowrap ${d.change30 && d.change30 > 0 ? 'up' : 'muted'}`}>
              {d.change30 === null ? '—' : d.change30 > 0 ? `+${fmtKg(d.change30)} kg` : d.change30 < 0 ? `${fmtKg(d.change30)} kg` : 'Igual'}
            </td>
          )}
          <td className="num">{d.history.length}</td>
          <td>{next ?? <span className="muted">No está en su rutina</span>}</td>
        </>
      )}
    </tr>
  )
}
