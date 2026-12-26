import { useEffect, useMemo, useState } from 'react'
import type { Exercise } from '../logic/contentSchema'
import { IMAGE_BASE, search, type SourceExercise } from '../logic/exerciseSource'
import { Modal } from './Modal'
import { CREDIT, dataset, sourceGif } from './publish'
import { applyMediaChange, kindOf, newPath, type MediaTarget } from '../logic/mediaChange'
import { checkToken, commit, deployState, getToken, headSha, readText, REPO, setToken } from './github'

const MAX_MB = 90
const WARN_MB = 25

type Pick = { kind: 'source'; ex: SourceExercise } | { kind: 'file'; file: File; url: string }
type Status = { kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'error'; text: string } | { kind: 'publishing'; sha: string } | { kind: 'done' }

/** Buscador en la base libre de ejercicios (free-exercise-db) con miniaturas. */
export function SourceSearch({ initial, picked, onPick, onError }: { initial: string; picked: string | null; onPick: (ex: SourceExercise) => void; onError: (msg: string) => void }) {
  const [query, setQuery] = useState(initial)
  const [results, setResults] = useState<SourceExercise[] | null>(null)
  return (
    <div className="stack">
      <form
        className="tokenbox__row"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            setResults(search(await dataset(), query).slice(0, 24))
          } catch (err) {
            onError((err as Error).message)
          }
        }}
      >
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="En inglés: triceps rope, cable curl, leg press…" aria-label="Buscar ejercicio en la base libre" />
        <button type="submit" className="btn">
          Buscar
        </button>
      </form>
      {results && results.length === 0 && <p className="muted">Nada con esas palabras. Prueba con menos o en inglés.</p>}
      {results && results.length > 0 && (
        <ul className="srcgrid">
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" className={`srcgrid__item${picked === r.id ? ' srcgrid__item--on' : ''}`} onClick={() => onPick(r)}>
                <span className="srcgrid__imgs">
                  {r.images.slice(0, 2).map((p) => (
                    <img key={p} src={IMAGE_BASE + p} alt="" loading="lazy" />
                  ))}
                </span>
                <span>{r.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Clave de GitHub: se pega una vez y queda solo en este navegador. */
export function TokenBox({ onReady }: { onReady: () => void }) {
  const [value, setValue] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <div className="tokenbox">
      <p>
        Para publicar fotos y vídeos hace falta tu <strong>clave de GitHub</strong> (empieza por <code>github_pat_</code>). Se guarda solo en este navegador.
      </p>
      <div className="tokenbox__row">
        <input type="password" autoComplete="off" placeholder="github_pat_…" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Clave de GitHub" />
        <button
          type="button"
          className="btn btn--primary"
          disabled={!value.trim()}
          onClick={async () => {
            setMsg('Comprobando…')
            try {
              await checkToken(value.trim())
              setToken(value.trim())
              setValue('')
              setMsg(null)
              onReady()
            } catch (e) {
              setMsg((e as Error).message)
            }
          }}
        >
          Comprobar y guardar
        </button>
      </div>
      {msg && <p className="muted">{msg}</p>}
    </div>
  )
}

/** Ventana para cambiar la animación/vídeo o la foto de un ejercicio y publicarlo. */
export function MediaEditor({ exercise, demo, onClose }: { exercise: Exercise; demo: boolean; onClose: () => void }) {
  const [token, setTok] = useState(getToken())
  const [target, setTarget] = useState<MediaTarget>('media')
  const [pick, setPick] = useState<Pick | null>(null)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [broken, setBroken] = useState(false)

  useEffect(() => () => (pick?.kind === 'file' ? URL.revokeObjectURL(pick.url) : undefined), [pick])

  // Mientras se publica, se pregunta a GitHub cada 15 s.
  useEffect(() => {
    if (status.kind !== 'publishing') return
    const id = window.setInterval(async () => {
      const s = await deployState(status.sha)
      if (s === 'success') setStatus({ kind: 'done' })
      if (s === 'failure') setStatus({ kind: 'error', text: 'La publicación falló en GitHub. Mira la pestaña Actions del repositorio.' })
    }, 15_000)
    return () => window.clearInterval(id)
  }, [status])

  const fileProblem = useMemo(() => {
    if (pick?.kind !== 'file') return null
    const kind = kindOf(pick.file.name)
    if (!kind) return 'Formato no admitido. Usa MP4 o WEBM para vídeo, y GIF, JPG, PNG o WEBP para imagen.'
    if (target === 'photo' && kind !== 'image') return 'La foto de la máquina tiene que ser una imagen.'
    if (pick.file.size === 0 || broken) return 'Ese archivo está vacío o dañado: no se puede ver.'
    const mb = pick.file.size / 1e6
    if (mb > MAX_MB) return `Pesa ${mb.toFixed(0)} MB: el máximo es ${MAX_MB} MB. Recórtalo o bájale la calidad.`
    return null
  }, [pick, target, broken])

  const busy = status.kind === 'busy' || status.kind === 'publishing'

  async function save() {
    if (demo || !token || !pick || fileProblem) return
    try {
      setStatus({ kind: 'busy', text: 'Preparando el archivo…' })
      let bytes: Uint8Array
      let name: string
      let credit: string | undefined
      if (pick.kind === 'source') {
        bytes = await sourceGif(pick.ex)
        name = 'anim.gif'
        credit = CREDIT
      } else {
        bytes = new Uint8Array(await pick.file.arrayBuffer())
        name = pick.file.name
      }
      setStatus({ kind: 'busy', text: 'Subiendo a GitHub…' })
      const path = newPath(exercise.id, target, name, Date.now())
      const base = await headSha(token)
      const current = await readText(token, 'content/exercises.json', base)
      const next = applyMediaChange(current, exercise.id, target, path, credit)
      const what = target === 'photo' ? 'foto' : pick.kind === 'source' ? 'animación' : kindOf(name) === 'video' ? 'vídeo' : 'animación'
      const sha = await commit(token, `Panel: nueva ${what} para ${exercise.id}`, [
        { path: `content/${path}`, bytes },
        { path: 'content/exercises.json', text: next.json },
        ...next.unused.map((p) => ({ path: `content/${p}`, delete: true as const })),
      ], base)
      setStatus({ kind: 'publishing', sha })
    } catch (e) {
      setStatus({ kind: 'error', text: (e as Error).message })
    }
  }

  return (
    <Modal labelledBy="me-title" locked={status.kind === 'busy'} onClose={onClose}>
        <header className="panel__head panel__head--row">
          <div>
            <h2 id="me-title">Cambiar foto o animación</h2>
            <p className="muted">{exercise.name}</p>
          </div>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={status.kind === 'busy'}>
            Cerrar
          </button>
        </header>

        {!demo && !token ? (
          <TokenBox onReady={() => setTok(getToken())} />
        ) : status.kind === 'publishing' || status.kind === 'done' ? (
          <div className="stack">
            {status.kind === 'publishing' ? (
              <p className="banner" role="status">
                Guardado en GitHub. Publicando la app… suele tardar 2 o 3 minutos. Puedes cerrar esta ventana.
              </p>
            ) : (
              <p className="banner banner--ok" role="status">
                Publicado. En los móviles saldrá "Hay una versión nueva" la próxima vez que abran la app.
              </p>
            )}
            <a className="muted" href={`https://github.com/${REPO.owner}/${REPO.name}/actions`} target="_blank" rel="noreferrer">
              Ver la publicación en GitHub
            </a>
          </div>
        ) : (
          <div className="stack">
            <div className="seg" role="radiogroup" aria-label="Qué cambiar">
              {(
                [
                  ['media', 'Cómo se hace (vídeo o animación)'],
                  ['photo', 'Foto de la máquina'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={target === v}
                  className={`seg__btn${target === v ? ' seg__btn--on' : ''}`}
                  onClick={() => {
                    setTarget(v)
                    setPick(null)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {target === 'media' && (
              <section className="stack">
                <h3>Buscar en la base libre de ejercicios</h3>
                <SourceSearch
                  initial={exercise.source?.name ?? ''}
                  picked={pick?.kind === 'source' ? pick.ex.id : null}
                  onPick={(ex) => {
                    setPick({ kind: 'source', ex })
                    setStatus({ kind: 'idle' })
                  }}
                  onError={(text) => setStatus({ kind: 'error', text })}
                />
              </section>
            )}

            <section className="stack">
              <h3>{target === 'photo' ? 'Subir la foto' : 'O subir tu propio vídeo o imagen'}</h3>
              <input
                type="file"
                accept={target === 'photo' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm,image/gif,image/jpeg,image/png,image/webp'}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  setBroken(false)
                  if (f) setPick({ kind: 'file', file: f, url: URL.createObjectURL(f) })
                }}
              />
              {pick?.kind === 'file' && !fileProblem && (
                <div className="preview">
                  {kindOf(pick.file.name) === 'video' ? <video src={pick.url} controls muted loop playsInline onError={() => setBroken(true)} /> : <img src={pick.url} alt="" onError={() => setBroken(true)} />}
                  {pick.file.size / 1e6 > WARN_MB && (
                    <p className="muted">
                      Pesa {(pick.file.size / 1e6).toFixed(0)} MB y cada móvil lo descarga entero. Si puedes, bájale la resolución a 720p.
                    </p>
                  )}
                </div>
              )}
              {fileProblem && <p className="banner banner--error">{fileProblem}</p>}
            </section>

            {status.kind === 'error' && <p className="banner banner--error">{status.text}</p>}
            {status.kind === 'busy' && (
              <p className="banner" role="status">
                {status.text}
              </p>
            )}

            {demo && <p className="banner">En el modo demo no se publica nada: entra con tu cuenta para cambiarlo de verdad.</p>}
            <div className="actions">
              {!demo && (
                <button type="button" className="btn btn--ghost" onClick={() => (setToken(null), setTok(null))} disabled={busy}>
                  Olvidar la clave
                </button>
              )}
              <button type="button" className="btn btn--primary" disabled={demo || !pick || !!fileProblem || busy} onClick={save}>
                Guardar y publicar
              </button>
            </div>
          </div>
        )}
    </Modal>
  )
}
