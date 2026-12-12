import { useCallback, useEffect, useState } from 'react'
import type { ExerciseEdit, RemotePlan } from '../logic/remoteContent'
import type { SessionDoc } from '../sync/types'
import type { AdminStatus, DashboardApi, DashboardUser, TokenRow } from './api'
import { ExercisesTab } from './ExercisesTab'
import { LinksTab } from './LinksTab'
import { RoutinesTab } from './RoutinesTab'
import { TrainingTab } from './TrainingTab'

type Tab = 'entrenos' | 'rutinas' | 'ejercicios' | 'enlaces'
const TABS: { id: Tab; label: string }[] = [
  { id: 'entrenos', label: 'Entrenos' },
  { id: 'rutinas', label: 'Rutinas' },
  { id: 'ejercicios', label: 'Ejercicios' },
  { id: 'enlaces', label: 'Enlaces' },
]

interface Data {
  sessions: SessionDoc[]
  plans: Record<string, RemotePlan>
  edits: Record<string, ExerciseEdit>
  tokens: TokenRow[]
}

const logo = `${import.meta.env.BASE_URL}icons/favicon.svg`

export function Dashboard({ api }: { api: DashboardApi }) {
  const [user, setUser] = useState<DashboardUser | null | undefined>(undefined)
  const [admin, setAdmin] = useState<AdminStatus | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(() => (TABS.find((t) => `#${t.id}` === location.hash)?.id ?? 'entrenos'))

  useEffect(() => api.onUser(setUser), [api])

  useEffect(() => {
    if (!user) return
    let alive = true
    api
      .adminStatus()
      .then((s) => alive && setAdmin(s))
      .catch((e) => alive && setError(String(e.message ?? e)))
    return () => {
      alive = false
    }
  }, [api, user])

  const reload = useCallback(async () => {
    try {
      const [sessions, plans, edits, tokens] = await Promise.all([api.listSessions(), api.getPlans(), api.getEdits(), api.listTokens()])
      setData({ sessions, plans, edits, tokens })
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [api])

  useEffect(() => {
    if (admin !== 'admin') return
    let alive = true
    Promise.all([api.listSessions(), api.getPlans(), api.getEdits(), api.listTokens()])
      .then(([sessions, plans, edits, tokens]) => alive && setData({ sessions, plans, edits, tokens }))
      .catch((e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [api, admin])

  const go = (t: Tab) => {
    setTab(t)
    history.replaceState(null, '', `#${t}`)
  }

  return (
    <div className="dash">
      <header className="top">
        <div className="brand">
          <img src={logo} alt="" width={40} height={40} />
          <div>
            <strong>GarguayoFit</strong>
            <span className="muted">Panel</span>
          </div>
        </div>
        {admin === 'admin' && (
          <nav className="tabs" aria-label="Secciones">
            {TABS.map((t) => (
              <button key={t.id} type="button" className={`tabs__btn ${tab === t.id ? 'tabs__btn--on' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>
        )}
        {user && (
          <div className="who">
            <span className="muted small">{user.name}</span>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => api.signOut()}>
              {api.mode === 'demo' ? 'Reiniciar demo' : 'Salir'}
            </button>
          </div>
        )}
      </header>

      {api.mode === 'demo' && (
        <p className="demo-banner" role="note">
          <strong>Modo demo:</strong> los entrenos son inventados y los cambios solo se guardan en este navegador. Para ver los de verdad, pega tu configuración de
          Firebase en <code>src/sync/firebaseConfig.ts</code> (ver README).
        </p>
      )}

      <main className="main">
        {error && (
          <p className="banner banner--error" role="alert">
            {error}
          </p>
        )}
        {user === undefined ? (
          <p className="muted">Cargando…</p>
        ) : user === null ? (
          <Center>
            <h1>Panel de GarguayoFit</h1>
            <p className="muted">Entra con tu cuenta de Google para ver los entrenos y editar las rutinas.</p>
            <button type="button" className="btn btn--primary btn--big" onClick={() => api.signIn().catch((e) => setError(e.message))}>
              Entrar con Google
            </button>
          </Center>
        ) : admin === 'claimable' ? (
          <Center>
            <h1>Primera vez</h1>
            <p className="muted">
              Todavía no hay nadie al mando de este panel. Si es tu proyecto de Firebase, quédate como administrador: después nadie más podrá hacerlo (salvo que tú le des
              permiso).
            </p>
            <button
              type="button"
              className="btn btn--primary btn--big"
              onClick={async () => {
                try {
                  await api.claimAdmin()
                  setAdmin('admin')
                } catch (e) {
                  setError((e as Error).message)
                }
              }}
            >
              Ser el administrador
            </button>
          </Center>
        ) : admin === 'denied' ? (
          <Center>
            <h1>Sin permiso</h1>
            <p className="muted">Esta cuenta no es la del administrador del panel. Sal y entra con la cuenta correcta.</p>
          </Center>
        ) : !data ? (
          <p className="muted">Cargando datos…</p>
        ) : tab === 'entrenos' ? (
          <TrainingTab sessions={data.sessions} onReload={reload} />
        ) : tab === 'rutinas' ? (
          <RoutinesTab api={api} plans={data.plans} edits={data.edits} onSaved={reload} />
        ) : tab === 'ejercicios' ? (
          <ExercisesTab api={api} edits={data.edits} onSaved={reload} />
        ) : (
          <LinksTab api={api} tokens={data.tokens} onChange={reload} />
        )}
      </main>
    </div>
  )
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="center">{children}</div>
}
