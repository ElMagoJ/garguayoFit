import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, NotebookPen } from 'lucide-react'
import { getHistory } from '../db/repo'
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
  const hasWeight = exercise.weightIncrement > 0

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="history-title">
      <div className="screen history">
        <header className="topbar">
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Volver">
            <ChevronLeft size={34} strokeWidth={2.5} />
          </button>
          <p className="topbar__name topbar__title">Lo que hiciste</p>
        </header>
        <h1 id="history-title" className="history__title">
          {exercise.name}
        </h1>

        {entries && entries.length === 0 && (
          <div className="history__empty card">
            <NotebookPen size={44} strokeWidth={1.75} aria-hidden />
            <p>Aún no hay nada apuntado.</p>
            <p className="history__empty-sub">Cuando marques una serie con el tic, aparecerá aquí con su fecha.</p>
          </div>
        )}

        <ol className="history__list">
          {entries?.map((e) => (
            <li key={e.sessionId} className="history__day card">
              <h2 className="history__date">
                {relativeDay(e.date)}
                {relativeDay(e.date) !== longDate(e.date) && <span className="history__date-sub">{longDate(e.date)}</span>}
              </h2>
              <table className="history__table">
                <thead>
                  <tr>
                    <th scope="col">Serie</th>
                    {hasWeight && <th scope="col">Peso</th>}
                    <th scope="col">Veces</th>
                  </tr>
                </thead>
                <tbody>
                  {e.sets.map((s, k) => (
                    <tr key={k}>
                      <td>{k + 1}</td>
                      {hasWeight && <td>{fmtKg(s.weight)} kg</td>}
                      <td>{s.reps}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
