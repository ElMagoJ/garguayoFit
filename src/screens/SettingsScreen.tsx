import { CalendarDays, ChevronLeft, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SessionRow } from '../db/schema'
import type { Profile, Routine } from '../logic/contentSchema'

interface Props {
  profile: Profile
  routine: Routine
  session: SessionRow | null
  onClose: () => void
  onChangeProfile: () => void
  onChangeDay: (dayId: string) => void
  extra?: ReactNode
}

export function SettingsScreen({ profile, routine, session, onClose, onChangeProfile, onChangeDay, extra }: Props) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="screen settings">
        <header className="topbar">
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Volver">
            <ChevronLeft size={34} strokeWidth={2.5} />
          </button>
          <h1 id="settings-title" className="topbar__name topbar__title">
            Ajustes
          </h1>
        </header>

        <section className="settings__group">
          <h2 className="settings__h">
            <CalendarDays size={26} aria-hidden /> ¿Qué día quieres hacer hoy?
          </h2>
          <div className="settings__days">
            {routine.days.map((d) => {
              const current = session?.finishedAt === null && session.dayId === d.id
              return (
                <button
                  key={d.id}
                  type="button"
                  className={`btn btn--block ${current ? 'btn--primary' : 'btn--quiet'}`}
                  aria-pressed={current}
                  onClick={() => onChangeDay(d.id)}
                >
                  {d.name}
                </button>
              )
            })}
          </div>
          <p className="settings__note">Lo normal es no tocar esto: la app pasa sola al día siguiente.</p>
        </section>

        <section className="settings__group">
          <h2 className="settings__h">
            <UserRound size={26} aria-hidden /> Persona
          </h2>
          <p className="settings__value">Ahora entrena: {profile.name}</p>
          <button type="button" className="btn btn--quiet btn--block" onClick={onChangeProfile}>
            Cambiar de persona
          </button>
        </section>

        {extra}

        <p className="settings__version">Versión {__APP_VERSION__}</p>
      </div>
    </div>
  )
}
