import { useCallback, useEffect, useState } from 'react'
import { getExercise, getProfile, profiles, routineFor } from './content'
import { parseProfileLink } from './logic/link'
import { prepareContent } from './sync/startSync'
import { dropEmptyRepeat, requeueProfile, createSession, db, getSetting, getToday, reopenSession, setSetting, switchDay, type TodayState } from './db/repo'
import { useOverlay } from './components/useOverlay'
import { nextDayId } from './logic/schedule'
import { DoneScreen } from './screens/DoneScreen'
import { HomeScreen } from './screens/HomeScreen'
import { useLiveQuery } from 'dexie-react-hooks'
import { HistoryScreen } from './screens/HistoryScreen'
import { MediaViewer } from './screens/MediaViewer'
import { ProfilePicker } from './screens/ProfilePicker'
import { SettingsScreen } from './screens/SettingsScreen'
import { Workout } from './screens/Workout'
import './styles/screens.css'
import { BackupSection } from './screens/BackupSection'
import { InstallCard } from './pwa/InstallCard'
import { UpdateGate } from './pwa/UpdateGate'

type Overlay = { kind: 'media'; exerciseId: string } | { kind: 'history'; exerciseId: string } | { kind: 'settings' } | { kind: 'picker' }

export default function App() {
  return (
    <UpdateGate>
      <AppContent />
    </UpdateGate>
  )
}

function AppContent() {
  const [profileId, setProfileId] = useState<string | null | undefined>(undefined)
  const [today, setToday] = useState<TodayState | null>(null)
  const { overlay, open, close } = useOverlay<Overlay>()
  // Inicio: se enseña al abrir mientras el entreno de hoy no tenga ninguna serie marcada.
  const [restored, setRestored] = useState(false)
  const [started, setStarted] = useState<number | null>(null)

  // Rutina del dashboard (si la hay) lista antes de enseñar nada; contentRev fuerza el repintado al cambiar.
  const [preparedFor, setPreparedFor] = useState<string | null>(null)
  const [contentRev, setContentRev] = useState(0)

  const profile = getProfile(profileId)
  const ready = !!profile && preparedFor === profile.id
  const routine = profile && ready ? routineFor(profile) : undefined

  useEffect(() => {
    ;(async () => {
      // Enlace personal (…/#yoli): fija el perfil de este móvil sin preguntar.
      const link = parseProfileLink(location.hash, profiles.map((p) => p.id))
      if (link) {
        await setSetting('profileId', link.profileId)
        if (link.token) {
          const before = await getSetting<string>('syncToken')
          // El código solo vale para el perfil de su enlace: se guardan juntos.
          await setSetting('syncToken', link.token)
          await setSetting('syncProfile', link.profileId)
          // Código nuevo: lo que se hizo mientras el viejo no valía se envía ahora (reenviar no duplica).
          if (before && before !== link.token) await requeueProfile(link.profileId)
        }
        history.replaceState(history.state, '', location.pathname + location.search)
      }
      const id = await getSetting<string>('profileId')
      setProfileId(getProfile(id) ? id! : null)
    })()
    // El enlace se abre con la app ya abierta en esa ventana: se vuelve a cargar para que valga.
    const onHash = () => {
      if (parseProfileLink(location.hash, profiles.map((p) => p.id))) location.reload()
    }
    window.addEventListener('hashchange', onHash)
    // Pide al navegador que no borre los datos si el móvil va justo de espacio.
    navigator.storage?.persist?.()
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (!profileId) return
    let alive = true
    prepareContent(profileId)
      .catch((e) => console.warn('[sync]', e))
      .finally(() => {
        if (!alive) return
        setPreparedFor(profileId)
        setContentRev((r) => r + 1)
      })
    return () => {
      alive = false
    }
  }, [profileId])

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
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (profileId) void prepareContent(profileId).then(() => setContentRev((r) => r + 1))
      load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load, profileId])

  const activeId = today?.kind === 'active' ? today.session.id! : null
  const anyDone = useLiveQuery(async () => (activeId == null ? false : (await db.sets.where('sessionId').equals(activeId).filter((r) => r.done).count()) > 0), [activeId])

  if (profileId === undefined || (profile && !ready)) return <div className="screen" aria-busy="true" data-rev={contentRev} />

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

  const openSettings = () => {
    setRestored(false)
    open({ kind: 'settings' })
  }

  const settings = (
    <SettingsScreen
      profile={profile}
      routine={routine}
      session={today.session}
      anyDone={!!anyDone}
      onClose={close}
      // Se elige encima de lo que hay, con "Volver": hasta que no toque otro nombre, sigue siendo quien era.
      onChangeProfile={() => open({ kind: 'picker' })}
      extra={
        <>
          <InstallCard />
          <BackupSection
            restored={restored}
            onRestored={async () => {
              const id = await getSetting<string>('profileId')
              setRestored(true)
              if (id === profile.id) return load()
              setToday(null)
              setProfileId(getProfile(id) ? id! : null)
            }}
          />
        </>
      }
      onChangeDay={async (dayId) => {
        // Ya está en ese día: no se toca lo que lleva hecho.
        if (today.kind === 'active' && today.session.dayId === dayId) return close()
        const s = today.kind === 'active' ? await switchDay(today.session, profile, routine, dayId) : await createSession(profile, routine, dayId)
        setToday({ kind: 'active', session: s })
        setStarted(s.id!)
        close()
      }}
    />
  )

  const media = overlay?.kind === 'media' ? getExercise(overlay.exerciseId) : undefined
  const historyEx = overlay?.kind === 'history' ? getExercise(overlay.exerciseId) : undefined

  if (overlay?.kind === 'picker') {
    return (
      <ProfilePicker
        current={profile.id}
        onBack={close}
        onPick={async (id) => {
          close()
          if (id === profile.id) return
          await setSetting('profileId', id)
          setToday(null)
          setStarted(null)
          setProfileId(id)
        }}
      />
    )
  }

  return (
    <>
      <div inert={overlay ? true : undefined}>
        {today.kind === 'active' && anyDone === undefined ? (
          <div className="screen" aria-busy="true" />
        ) : today.kind === 'active' && !anyDone && started !== today.session.id ? (
          <HomeScreen profile={profile} routine={routine} session={today.session} onStart={() => setStarted(today.session.id!)} onSettings={openSettings} />
        ) : today.kind === 'active' ? (
          <Workout
            key={today.session.id}
            routine={routine}
            session={today.session}
            onShowMedia={(exerciseId) => open({ kind: 'media', exerciseId })}
            onShowHistory={(exerciseId) => open({ kind: 'history', exerciseId })}
            onSettings={openSettings}
            onFinished={load}
            onDiscarded={async () => {
              if (await dropEmptyRepeat(today.session)) load()
              setStarted(null)
            }}
          />
        ) : (
          <DoneScreen
            profile={profile}
            routine={routine}
            session={today.session}
            onSettings={openSettings}
            onAnother={async () => {
              const s = await createSession(profile, routine, nextDayId(routine, today.session.dayId))
              setStarted(s.id!)
              setToday({ kind: 'active', session: s })
            }}
            onResume={async () => {
              const s = today.session
              await reopenSession(s.id!)
              setStarted(s.id!)
              setToday({ kind: 'active', session: { ...s, finishedAt: null } })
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
