import { useLiveQuery } from 'dexie-react-hooks'
import { NotebookPen } from 'lucide-react'
import { BackBar } from '../components/BackBar'
import { getHistory } from '../db/repo'
import { cardioOf, fmtNum, isCardio } from '../logic/cardio'
import type { Exercise } from '../logic/contentSchema'
import { longDate, relativeDay } from '../logic/dates'
import { fmtKg } from '../logic/format'

interface Props {
  profileId: string
  exercise: Exercise
  onClose: () => void
}

/** Lo apuntado en un ejercicio, del día más reciente al más antiguo. */
export function HistoryScreen({ profileId, exercise, onClose }: Props) {
  const entries = useLiveQuery(() => getHistory(profileId, exercise.id), [profileId, exercise.id])
  const cardio = isCardio(exercise)
  const hasWeight = exercise.weightIncrement > 0

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="history-title">
      <div className="screen history">
        <BackBar onBack={onClose} />
        <h1 id="history-title" className="history__title">
          Lo que hiciste en: {exercise.name}
        </h1>

        {entries && entries.length === 0 && (
          <div className="history__empty card">
            <NotebookPen size={44} strokeWidth={1.75} aria-hidden />
            <p>Aún no hay nada apuntado.</p>
            <p className="history__empty-sub">{cardio ? 'Cuando lo marques' : 'Cuando marques una serie'} con el tic, aparecerá aquí con su fecha.</p>
          </div>
        )}

        <ol className="history__list">
          {entries?.map((e) => (
            <li key={e.sessionId} className="history__day card">
              <h2 className="history__date">
                {relativeDay(e.date)}
                {relativeDay(e.date) !== longDate(e.date) && <span className="history__date-sub">{longDate(e.date)}</span>}
              </h2>
              <table className={`history__table${cardio ? ' history__table--cardio' : ''}`}>
                <thead>
                  {cardio ? (
                    <tr>
                      {/* Sin rótulo a la vista: las cuatro palabras no caben en un móvil de 360 px. */}
                      <th scope="col">
                        <span className="visually-hidden">Tramo</span>
                      </th>
                      <th scope="col">Minutos</th>
                      <th scope="col">Velocidad</th>
                      <th scope="col">Inclinación</th>
                    </tr>
                  ) : (
                    <tr>
                      <th scope="col">Serie</th>
                      {hasWeight && <th scope="col">Peso</th>}
                      <th scope="col">Repes</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {e.sets.map((s, k) => {
                    if (cardio) {
                      const v = cardioOf(s)
                      return (
                        <tr key={k}>
                          <td>{k + 1}</td>
                          <td>{v ? fmtNum(v.minutes) : '—'}</td>
                          <td>
                            {v ? fmtNum(v.speed) : '—'}
                            {v && <span className="history__unit"> km/h</span>}
                          </td>
                          <td>{v ? `${fmtNum(v.incline)} %` : '—'}</td>
                        </tr>
                      )
                    }
                    return (
                      <tr key={k}>
                        <td>{k + 1}</td>
                        {hasWeight && <td>{fmtKg(s.weight)} kg</td>}
                        <td>{s.reps}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
