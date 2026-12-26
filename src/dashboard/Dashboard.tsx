import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExerciseEdit, RemotePlan } from '../logic/remoteContent'
import type { SessionDoc } from '../sync/types'
import { getRoutine, profiles } from '../content'
import type { Routine } from '../logic/contentSchema'
import { applyGymChange, asPlanFor } from './logic'
import type { AdminStatus, DashboardApi, DashboardUser, TokenRow } from './api'
import { ExerciseBoard } from './ExerciseBoard'
import { ExercisesTab, type CatalogDraft } from './ExercisesTab'
import { isCardioId, loadWithHidden, makeFamily, saveWithHidden } from './family'
import { historyFor } from './insights'
import { InstallButton } from './InstallButton'
import { OverviewTab } from './OverviewTab'
import { LinksTab } from './LinksTab'
import { RoutinesTab, type RoutineDrafts } from './RoutinesTab'
import { TrainingTab } from './TrainingTab'

type Tab = 'resumen' | 'ejercicio' | 'entrenos' | 'rutinas' | 'catalogo' | 'enlaces'
const TABS: { id: Tab; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'ejercicio', label: 'Por ejercicio' },
  { id: 'entrenos', label: 'Por persona' },
  { id: 'rutinas', label: 'Rutinas' },
  { id: 'catalogo', label: 'Catálogo' },
  { id: 'enlaces', label: 'Enlaces' },
]
/** Cada cuánto se vuelven a pedir los entrenos con el panel abierto. */
/**
 * Cada recarga lee todos los entrenos de Firestore (la versión «lite» no tiene escuchas en vivo), y el
 * plan gratis da 50.000 lecturas al día. Por eso no hay temporizador: se recarga al volver a la
 * ventana si han pasado 10 minutos, o con el botón «Actualizado hace…».
 */
const STALE_MS = 10 * 60_000
const parseHash = () => {
  const [t, arg] = location.hash.slice(1).split('/')
  const tab = TABS.find((x) => x.id === t)?.id ?? (t === 'ejercicios' ? 'catalogo' : 'resumen')
  try {
    return { tab, arg: arg ? decodeURIComponent(arg) : null }
  } catch {
    return { tab, arg: null }
  }
}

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
  const [tab, setTab] = useState<Tab>(() => parseHash().tab)
  const [exerciseId, setExerciseId] = useState<string | null>(() => (parseHash().tab === 'ejercicio' ? parseHash().arg : null))
  const [person, setPerson] = useState<string | null>(() => (parseHash().tab === 'entrenos' ? parseHash().arg : null))
  const [withHidden, setWithHidden] = useState(loadWithHidden)
  const [loadedAt, setLoadedAt] = useState<number | null>(null)
  const loadedRef = useRef<number | null>(null)
  useEffect(() => {
    loadedRef.current = loadedAt
  }, [loadedAt])
  const [, tick] = useState(0)
  // Cambios sin guardar de Rutinas y Catálogo: aquí, para que no se pierdan al cambiar de pestaña.
  const [drafts, setDrafts] = useState<RoutineDrafts>({})
  const [catalogDraft, setCatalogDraft] = useState<CatalogDraft>(null)
  const unsaved = Object.keys(drafts).length > 0 || catalogDraft !== null
  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])
  // Solo vale la última recarga: una empezada antes de guardar traería lo de antes.
  const reloadSeq = useRef(0)
  const family = useMemo(() => makeFamily(data?.plans ?? {}, data?.edits ?? {}, withHidden), [data, withHidden])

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
    const seq = ++reloadSeq.current
    try {
      const [sessions, plans, edits, tokens] = await Promise.all([api.listSessions(), api.getPlans(), api.getEdits(), api.listTokens()])
      if (seq !== reloadSeq.current) return
      setData({ sessions, plans, edits, tokens })
      setLoadedAt(Date.now())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [api])

  useEffect(() => {
    if (admin !== 'admin') return
    let alive = true
    Promise.all([api.listSessions(), api.getPlans(), api.getEdits(), api.listTokens()])
      .then(([sessions, plans, edits, tokens]) => {
        if (!alive) return
        setData({ sessions, plans, edits, tokens })
        setLoadedAt(Date.now())
      })
      .catch((e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [api, admin])

  // Se actualiza al volver a la ventana si los datos tienen más de 10 minutos (ver STALE_MS).
  useEffect(() => {
    if (admin !== 'admin') return
    const onFocus = () => {
      if (!loadedRef.current || Date.now() - loadedRef.current > STALE_MS) void reload()
    }
    const clock = setInterval(() => tick((n) => n + 1), 30_000)
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(clock)
      window.removeEventListener('focus', onFocus)
    }
  }, [admin, reload])

  // Lo guardado se ve al momento, sin esperar a la recarga (si no, volvería lo de antes un instante).
  const planSaved = (who: string, routine: Routine) => {
    setData((d) => d && { ...d, plans: { ...d.plans, [who]: { routine, updatedAt: Date.now() } } })
    void reload()
  }
  const editsSaved = (edits: Record<string, ExerciseEdit>) => {
    setData((d) => d && { ...d, edits })
    void reload()
  }

  const go = (t: Tab, arg?: string) => {
    setTab(t)
    const hash = `#${t}${arg ? `/${encodeURIComponent(arg)}` : ''}`
    // pushState: el botón Atrás del navegador (o Alt+←) vuelve a la pestaña anterior.
    if (location.hash !== hash) history.pushState(null, '', hash)
    window.scrollTo({ top: 0 })
  }
  // Atrás/Adelante, o un enlace guardado como …/dashboard.html#ejercicio/press-inclinado-smith.
  useEffect(() => {
    const sync = () => {
      const h = parseHash()
      setTab(h.tab)
      if (h.tab === 'ejercicio') setExerciseId(h.arg)
      if (h.tab === 'entrenos') setPerson(h.arg)
    }
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
    }
  }, [])
  const openExercise = (id: string) => {
    setExerciseId(id)
    go('ejercicio', id)
  }
  const openPerson = (id: string) => {
    setPerson(id)
    go('entrenos', id)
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
              <button key={t.id} type="button" className={`tabs__btn ${tab === t.id ? 'tabs__btn--on' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id, (t.id === 'ejercicio' ? exerciseId : t.id === 'entrenos' ? person : null) ?? undefined)}>
                {t.label}
              </button>
            ))}
          </nav>
        )}
        {user && (
          <div className="who">
            {admin === 'admin' && data && (
              <>
                <label className="toggle small" title="Pruebas es tu perfil para probar la app">
                  <input
                    type="checkbox"
                    checked={withHidden}
                    onChange={(e) => {
                      setWithHidden(e.target.checked)
                      saveWithHidden(e.target.checked)
                    }}
                  />
                  Incluir Pruebas
                </label>
                <button type="button" className="btn btn--ghost btn--small" onClick={reload} title="Volver a pedir los entrenos">
                  {loadedAt ? `Actualizado ${ago(loadedAt)}` : 'Actualizar'}
                </button>
              </>
            )}
            <InstallButton />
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
        ) : tab === 'resumen' ? (
          <OverviewTab
            sessions={data.sessions}
            family={family}
            onOpenExercise={openExercise}
            onOpenPerson={openPerson}
            now={loadedAt ?? 0}
            onApplyChange={async (who, dayId, add, replace) => {
              const p = profiles.find((x) => x.id === who)!
              const base = data.plans[who]?.routine ?? asPlanFor(getRoutine(p.routine)!, who, p.name)
              const did = isCardioId(add) ? historyFor(data.sessions.filter((s) => s.dayId === dayId), who, add, true).at(-1)?.sets : undefined
              const routine = applyGymChange(base, dayId, add, replace, isCardioId, did)
              await api.savePlan(who, routine)
              planSaved(who, routine)
            }}
          />
        ) : tab === 'ejercicio' ? (
          <ExerciseBoard sessions={data.sessions} family={family} selected={exerciseId} onSelect={openExercise} now={loadedAt ?? 0} />
        ) : tab === 'entrenos' ? (
          <TrainingTab key={person ?? ''} sessions={data.sessions} family={family} person={person} onPerson={openPerson} />
        ) : tab === 'rutinas' ? (
          <RoutinesTab api={api} plans={data.plans} edits={data.edits} drafts={drafts} setDrafts={setDrafts} onSaved={planSaved} />
        ) : tab === 'catalogo' ? (
          <ExercisesTab api={api} edits={data.edits} draft={catalogDraft} setDraft={setCatalogDraft} onSaved={editsSaved} />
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

function ago(t: number) {
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 60) return 'ahora'
  const m = Math.round(s / 60)
  return m < 60 ? `hace ${m} min` : `a las ${new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`
}
