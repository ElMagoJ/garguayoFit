import { useCallback, useEffect, useState } from 'react'
import { getExercise, getProfile, getRoutine, profiles } from './content'
import { parseProfileLink } from './logic/link'
import { createSession, getSetting, getToday, setSetting, switchDay, type TodayState } from './db/repo'
import { useOverlay } from './components/useOverlay'
import { nextDayId } from './logic/schedule'
import { DoneScreen } from './screens/DoneScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { MediaViewer } from './screens/MediaViewer'
import { ProfilePicker } from './screens/ProfilePicker'
import { SettingsScreen } from './screens/SettingsScreen'
import { Workout } from './screens/Workout'
import './styles/screens.css'
import { BackupSection } from './screens/BackupSection'
import { InstallCard } from './pwa/InstallCard'
import { UpdateBanner } from './pwa/UpdateBanner'

type Overlay = { kind: 'media'; exerciseId: string } | { kind: 'history'; exerciseId: string } | { kind: 'settings' }

export default function App() {
  return (
    <>
      <UpdateBanner />
      <AppContent />
    </>
  )
}

function AppContent() {
  const [profileId, setProfileId] = useState<string | null | undefined>(undefined)
  const [today, setToday] = useState<TodayState | null>(null)
  const { overlay, open, close } = useOverlay<Overlay>()

  const profile = getProfile(profileId)
  const routine = profile ? getRoutine(profile.routine) : undefined

  useEffect(() => {
    ;(async () => {
      // Enlace personal (…/#yoli): fija el perfil de este móvil sin preguntar.
      const link = parseProfileLink(location.hash, profiles.map((p) => p.id))
      if (link) {
        await setSetting('profileId', link.profileId)
        if (link.token) await setSetting('syncToken', link.token)
        history.replaceState(history.state, '', location.pathname + location.search)
      }
      const id = await getSetting<string>('profileId')
      setProfileId(getProfile(id) ? id! : null)
    })()
    // Pide al navegador que no borre los datos si el móvil va justo de espacio.
    navigator.storage?.persist?.()
  }, [])

  const load = useCallback(() => {
    if (profile && routine) getToday(profile, routine).then(setToday)
  }, [profile, routine])

  useEffect(() => {
    let alive = true
    if (profile && routine) getToday(profile, routine).then((t) => alive && setToday(t))
    return () => {
      alive = false
    }
  }, [profile, routine])

  // Si la app se queda abierta de un día para otro, al volver se recalcula.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  if (profileId === undefined) return <div className="screen" aria-busy="true" />

  if (!profile || !routine) {
    return (
      <>
        <ProfilePicker
        onPick={async (id) => {
          await setSetting('profileId', id)
          setToday(null)
          setProfileId(id)
        }}
        />
      </>
    )
  }

  if (!today) return <div className="screen" aria-busy="true" />

  const settings = (
    <SettingsScreen
      profile={profile}
      routine={routine}
      session={today.session}
      onClose={close}
      onChangeProfile={async () => {
        close()
        await setSetting('profileId', null)
        setToday(null)
        setProfileId(null)
      }}
      extra={
        <>
          <InstallCard />
          <BackupSection
            onRestored={async () => {
              const id = await getSetting<string>('profileId')
              setToday(null)
              setProfileId(getProfile(id) ? id! : null)
              load()
            }}
          />
        </>
      }
      onChangeDay={async (dayId) => {
        const s = today.kind === 'active' ? await switchDay(today.session, profile, routine, dayId) : await createSession(profile, routine, dayId)
        setToday({ kind: 'active', session: s })
        close()
      }}
    />
  )

  const media = overlay?.kind === 'media' ? getExercise(overlay.exerciseId) : undefined
  const historyEx = overlay?.kind === 'history' ? getExercise(overlay.exerciseId) : undefined

  return (
    <>
      <div inert={overlay ? true : undefined}>
        {today.kind === 'active' ? (
          <Workout
            key={today.session.id}
            routine={routine}
            session={today.session}
            onShowMedia={(exerciseId) => open({ kind: 'media', exerciseId })}
            onShowHistory={(exerciseId) => open({ kind: 'history', exerciseId })}
            onSettings={() => open({ kind: 'settings' })}
            onFinished={load}
          />
        ) : (
          <DoneScreen
            profile={profile}
            routine={routine}
            session={today.session}
            onSettings={() => open({ kind: 'settings' })}
            onAnother={async () => {
              const s = await createSession(profile, routine, nextDayId(routine, today.session.dayId))
              setToday({ kind: 'active', session: s })
            }}
          />
        )}
      </div>
      {overlay?.kind === 'settings' && settings}
      {media && <MediaViewer exercise={media} onClose={close} />}
      {historyEx && <HistoryScreen profileId={profile.id} exercise={historyEx} onClose={close} />}
    </>
  )
}
