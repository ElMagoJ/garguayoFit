import { useLiveQuery } from 'dexie-react-hooks'
import { Settings } from 'lucide-react'
import { db, dayOf } from '../db/repo'
import type { SessionRow } from '../db/schema'
import type { Profile, Routine } from '../logic/contentSchema'
import { nextDayId } from '../logic/schedule'

interface Props {
  profile: Profile
  routine: Routine
  session: SessionRow
  onSettings: () => void
  onAnother: () => void
}

export function DoneScreen({ profile, routine, session, onSettings, onAnother }: Props) {
  const done = useLiveQuery(async () => (await db.sets.where('sessionId').equals(session.id!).toArray()).filter((s) => s.done).length, [session.id])
  const next = dayOf(routine, nextDayId(routine, session.dayId))

  return (
    <main className="screen done">
      <header className="topbar">
        <div className="topbar__title" />
        <button type="button" className="icon-btn" onClick={onSettings} aria-label="Ajustes">
          <Settings size={30} strokeWidth={2.25} />
        </button>
      </header>
      <div className="done__body">
        <div className="done__badge" aria-hidden>
          <svg viewBox="0 0 24 24" width="88" height="88">
            <path className="done__tick" d="M5 12.5 L10 17.5 L19 7" />
          </svg>
        </div>
        <h1 className="done__title">¡Hecho por hoy, {profile.name}!</h1>
        {done != null && (
          <p className="done__lead">
            Has apuntado {done} {done === 1 ? 'serie' : 'series'}. Todo queda guardado en este móvil.
          </p>
        )}
        <div className="done__next card">
          <p className="done__next-label">La próxima vez toca</p>
          <p className="done__next-day">{next.name}</p>
        </div>
      </div>
      <button type="button" className="link-btn done__again" onClick={onAnother}>
        Quiero entrenar otra vez hoy
      </button>
    </main>
  )
}
