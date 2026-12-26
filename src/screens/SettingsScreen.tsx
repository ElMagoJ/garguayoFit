import { CalendarDays, Moon, Sun, SunMoon, UserRound } from 'lucide-react'
import { setTheme, useTheme } from '../theme'
import { BackBar } from '../components/BackBar'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { useState, type ReactNode } from 'react'
import type { SessionRow } from '../db/schema'
import type { Profile, Routine, RoutineDay } from '../logic/contentSchema'

interface Props {
  profile: Profile
  routine: Routine
  session: SessionRow | null
  /** ¿Hay alguna serie marcada hoy? Entonces se pregunta antes de cambiar de día. */
  anyDone: boolean
  onClose: () => void
  onChangeProfile: () => void
  onChangeDay: (dayId: string) => void
  extra?: ReactNode
}

export function SettingsScreen({ profile, routine, session, anyDone, onClose, onChangeProfile, onChangeDay, extra }: Props) {
  const [askDay, setAskDay] = useState<RoutineDay | null>(null)
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="screen settings">
        <BackBar onBack={onClose} />
        <h1 id="settings-title" className="settings__title">
          Ajustes
        </h1>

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
                  onClick={() => (anyDone && !current ? setAskDay(d) : onChangeDay(d.id))}
                >
                  {d.name}
                </button>
              )
            })}
          </div>
          <ConfirmSheet
            open={askDay !== null}
            title={`¿Dejar este entreno y hacer ${askDay?.name ?? ''}?`}
            body="Lo que has marcado hoy se guarda, pero ese entreno se da por terminado."
            confirmLabel={`Sí, hacer ${askDay?.name ?? ''}`}
            cancelLabel="No, seguir con el que estaba"
            safeFirst
            onCancel={() => setAskDay(null)}
            onConfirm={() => {
              const d = askDay!
              setAskDay(null)
              onChangeDay(d.id)
            }}
          />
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

        <ThemeSection />

        {extra}

        <p className="settings__version">Versión {__APP_VERSION__}</p>
      </div>
    </div>
  )
}

function ThemeSection() {
  const theme = useTheme()
  return (
    <section className="settings__group" aria-labelledby="theme-h">
      <h2 id="theme-h" className="settings__h">
        <SunMoon size={26} aria-hidden /> Aspecto
      </h2>
      <div className="theme-switch">
        <button type="button" className={`btn btn--block ${theme === 'dark' ? 'btn--primary' : 'btn--quiet'}`} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
          <Moon size={26} aria-hidden /> Oscuro
        </button>
        <button type="button" className={`btn btn--block ${theme === 'light' ? 'btn--primary' : 'btn--quiet'}`} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
          <Sun size={26} aria-hidden /> Claro
        </button>
      </div>
    </section>
  )
}
