import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowUp, Plus, Settings, Sparkles, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { getExercise } from '../content'
import { dayOf, hasEarlierSession, sessionResults } from '../db/repo'
import type { SessionRow } from '../db/schema'
import { fmtNum } from '../logic/cardio'
import type { Profile, Routine } from '../logic/contentSchema'
import { fmtKg } from '../logic/format'
import { nextDayId } from '../logic/schedule'
import { cheer, improvementCount, sessionReport, type Win } from '../logic/wins'

interface Props {
  profile: Profile
  routine: Routine
  session: SessionRow
  onSettings: () => void
  onAnother: () => void
  /** Volver al mismo entreno (si le dieron a Terminar sin querer). */
  onResume: () => void
}

/** "Polea alta con agarre en V: empujar hacia abajo" → "Polea alta con agarre en V" */
const shortName = (id: string) => (getExercise(id)?.name ?? id).replace(/^\[Ejemplo\]\s*/, '').split(':')[0]
const kgNum = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 })

/** Número y unidad nunca se separan en dos líneas. */
const kg = (n: number) => `${fmtKg(n)}\u00a0kg`
const times = (n: number) => `${n}\u00a0${n === 1 ? 'repe' : 'repes'}`

interface Line {
  key: string
  icon: ReactNode
  name: string
  /** Qué ha mejorado hoy (o "Primera vez"). */
  text: string | null
  /** "La próxima vez sube a…" si se lo ha ganado. */
  up: string | null
}

/** Una fila por ejercicio: lo que ha mejorado hoy y, debajo, si la próxima vez sube. */
function linesFor(wins: Win[]): { lines: Line[]; quietFirsts: number } {
  const order: string[] = []
  const by = new Map<string, Win[]>()
  for (const w of wins) {
    if (!by.has(w.exerciseId)) {
      by.set(w.exerciseId, [])
      order.push(w.exerciseId)
    }
    by.get(w.exerciseId)!.push(w)
  }
  const lines: Line[] = []
  let quietFirsts = 0
  for (const id of order) {
    const ws = by.get(id)!
    const up = ws.find((w) => w.kind === 'nextUp')
    const main = ws.find((w) => w.kind !== 'nextUp')
    if (main?.kind === 'first' && !up) {
      quietFirsts++
      continue
    }
    let text: string | null = null
    let icon: ReactNode = <ArrowUp size={26} />
    if (main?.kind === 'weight') {
      text = `De ${fmtKg(main.from)} a ${kg(main.to)}`
      icon = <TrendingUp size={26} />
    } else if (main?.kind === 'reps') {
      text = `${times(main.extra)} más con ${kg(main.weight)}`
      icon = <Plus size={26} />
    } else if (main?.kind === 'bodyReps') {
      text = `${times(main.extra)} más que la última vez`
      icon = <Plus size={26} />
    } else if (main?.kind === 'cardioMinutes') {
      text = `${fmtNum(main.extra)}\u00a0min más que la última vez`
      icon = <Plus size={26} />
    } else if (main?.kind === 'first') {
      text = 'Primera vez'
    }
    lines.push({ key: id, icon, name: shortName(id), text, up: up?.kind === 'nextUp' ? `La próxima vez sube a ${kg(up.to)}` : null })
  }
  return { lines, quietFirsts }
}

export function DoneScreen({ profile, routine, session, onSettings, onAnother, onResume }: Props) {
  const report = useLiveQuery(async () => sessionReport(await sessionResults(session)), [session.id, session.routineId, session.dayId])
  const next = dayOf(routine, nextDayId(routine, session.dayId))
  const earlier = useLiveQuery(() => hasEarlierSession(session), [session.id])
  const mood = report && earlier !== undefined ? cheer(report, session.startedAt, !earlier) : null

  const { lines, quietFirsts: firsts } = report ? linesFor(report.wins) : { lines: [], quietFirsts: 0 }
  const improved = !!report && (improvementCount(report) > 0 || report.wins.some((w) => w.kind === 'cardioMinutes'))
  const delta = report && report.previousVolume != null ? Math.round(report.comparedVolume - report.previousVolume) : null

  return (
    <main className="screen done">
      <header className="topbar">
        <div className="topbar__title" />
        <button type="button" className="icon-btn" onClick={onSettings} aria-label="Ajustes">
          <Settings size={30} strokeWidth={2.25} />
        </button>
      </header>

      <section className="done__hero">
        <div className="done__mark" aria-hidden>
          <img src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="" width={128} height={128} />
          <span className="done__check">
            <svg viewBox="0 0 24 24" width="28" height="28">
              <path className="done__tick" d="M5 12.5 L10 17.5 L19 7" />
            </svg>
          </span>
        </div>
        <p className="done__who">Hecho por hoy, {profile.name}</p>
        {mood && (
          <>
            <h1 className="done__title">{mood.title}</h1>
            <p className="done__lead">{mood.line}</p>
          </>
        )}
      </section>

      {report && (report.sets > 0 || report.cardioMinutes > 0) && (
        <dl className={`done__stats${report.volume > 0 && report.cardioMinutes > 0 ? ' done__stats--four' : ''}`}>
          {report.sets > 0 && (
            <>
              <div>
                <dt>Series</dt>
                <dd>{report.sets}</dd>
              </div>
              <div>
                <dt>Repes</dt>
                <dd>{report.reps}</dd>
              </div>
              {report.volume > 0 && (
                <div>
                  <dt>Kilos movidos</dt>
                  <dd>{kgNum.format(report.volume)}</dd>
                </div>
              )}
            </>
          )}
          {report.cardioMinutes > 0 && (
            <div>
              <dt>Minutos de cardio</dt>
              <dd>{fmtNum(report.cardioMinutes)}</dd>
            </div>
          )}
        </dl>
      )}
      {delta != null && delta > 0 && (
        <p className="done__delta">
          {kgNum.format(delta)} kg más que la última vez en estos ejercicios.
        </p>
      )}

      {(lines.length > 0 || firsts > 0) && (
        <section className="done__wins card" aria-labelledby="wins-h">
          <h2 id="wins-h" className="done__wins-h">
            {improved ? 'Lo que has mejorado hoy' : 'Para la próxima vez'}
          </h2>
          <ul>
            {lines.map((l, i) => (
              <li key={l.key} className={l.up ? 'win win--up' : 'win'} style={{ animationDelay: `${180 + i * 90}ms` }}>
                <span className="win__icon" aria-hidden>
                  {l.icon}
                </span>
                <span className="win__body">
                  <span className="win__name">{l.name}</span>
                  {l.text && <span className="win__text">{l.text}</span>}
                  {l.up && <span className="win__up">{l.up}</span>}
                </span>
              </li>
            ))}
            {firsts > 0 && (
              <li className="win" style={{ animationDelay: `${180 + lines.length * 90}ms` }}>
                <span className="win__icon" aria-hidden>
                  <Sparkles size={26} />
                </span>
                <span className="win__body">
                  <span className="win__name">
                    {firsts === 1 ? 'Un ejercicio nuevo' : `${firsts} ejercicios nuevos`}
                  </span>
                  <span className="win__text">{firsts === 1 ? 'Ya tiene' : 'Ya tienen'} tu marca para comparar la próxima vez</span>
                </span>
              </li>
            )}
          </ul>
        </section>
      )}

      <div className="done__next card">
        <p className="done__next-label">La próxima vez toca</p>
        <p className="done__next-day">{next.name}</p>
      </div>

      <div className="done__more">
        <button type="button" className="link-btn" onClick={onResume}>
          Me faltó algo: volver al entreno
        </button>
        <button type="button" className="link-btn" onClick={onAnother}>
          Quiero entrenar otra vez hoy
        </button>
      </div>
    </main>
  )
}
