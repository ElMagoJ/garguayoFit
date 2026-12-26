import { useEffect, useMemo, useState } from 'react'
import { guessAccessory, type SourceExercise } from '../logic/exerciseSource'
import { kindOf, newPath } from '../logic/mediaChange'
import { musclesFromSource } from '../logic/muscles'
import type { Exercise, ExercisesFile } from '../logic/contentSchema'
import { addExerciseToJson, draftProblems, exerciseIdFrom, type NewExerciseDraft } from '../logic/newExercise'
import { commit, getToken, headSha, readText, REPO, setToken } from './github'
import { SourceSearch, TokenBox } from './MediaEditor'
import { Modal } from './Modal'
import { MusclePicker } from './Muscles'
import { CREDIT, sourceGif, useDeploy } from './publish'

type MediaPick = { kind: 'none' } | { kind: 'source'; ex: SourceExercise } | { kind: 'file'; file: File; url: string }
const MAX_MB = 90

/** Ventana para dar de alta un ejercicio en el catálogo y publicarlo en la app. */
export function NewExercise({ demo, onClose }: { demo: boolean; onClose: () => void }) {
  const [token, setTok] = useState(getToken())
  const [d, setD] = useState<NewExerciseDraft>({ name: '', muscles: [], accessory: null, pulleyHeight: null, weightIncrement: 2.5, note: null })
  const [incText, setIncText] = useState('2,5')
  const [mode, setMode] = useState<'source' | 'file' | 'none'>('source')
  const [media, setMedia] = useState<MediaPick>({ kind: 'none' })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sha, setSha] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)
  const deploy = useDeploy(sha)

  useEffect(() => () => (media.kind === 'file' ? URL.revokeObjectURL(media.url) : undefined), [media])

  const problems = useMemo(() => {
    const p = draftProblems(d)
    if (mode !== 'none' && media.kind === 'none') p.push(mode === 'source' ? 'Elige una animación de la lista o cambia a «Sin animación por ahora».' : 'Elige un archivo.')
    if (media.kind === 'file') {
      const k = kindOf(media.file.name)
      if (!k) p.push('Formato no admitido: MP4 o WEBM para vídeo; GIF, JPG, PNG o WEBP para imagen.')
      if (media.file.size === 0 || (k && broken)) p.push('Ese archivo está vacío o dañado: no se puede ver.')
      if (media.file.size / 1e6 > MAX_MB) p.push(`El archivo pesa más de ${MAX_MB} MB.`)
    }
    return p
  }, [d, mode, media, broken])

  const close = () => {
    if (!sha && (d.name.trim() || d.note || media.kind === 'file') && !confirm('¿Cerrar sin añadir el ejercicio? Se pierde lo que has escrito.')) return
    onClose()
  }

  const pickSource = (ex: SourceExercise) => {
    setMedia({ kind: 'source', ex })
    setD((x) => ({
      ...x,
      muscles: x.muscles.length ? x.muscles : musclesFromSource(ex.primaryMuscles, ex.secondaryMuscles, ex.name),
      accessory: x.accessory ?? guessAccessory(ex.name),
    }))
  }

  async function save() {
    if (!token || problems.length) return
    setError(null)
    try {
      setBusy('Leyendo el catálogo…')
      const base = await headSha(token)
      const current = await readText(token, 'content/exercises.json', base)
      const id = exerciseIdFrom(d.name, (JSON.parse(current) as ExercisesFile).exercises.map((e) => e.id))
      const stamp = Date.now()
      const files: { path: string; bytes: Uint8Array }[] = []
      let credit: string | undefined
      let source: Exercise['source']
      if (media.kind === 'source') {
        setBusy('Montando la animación…')
        files.push({ path: newPath(id, 'media', 'anim.gif', stamp), bytes: await sourceGif(media.ex) })
        credit = CREDIT
        source = { db: 'free-exercise-db', id: media.ex.id, name: media.ex.name, license: 'Unlicense (dominio público)', url: `https://github.com/yuhonas/free-exercise-db/tree/main/exercises/${media.ex.id}` }
      } else if (media.kind === 'file') {
        setBusy('Leyendo el archivo…')
        files.push({ path: newPath(id, 'media', media.file.name, stamp), bytes: new Uint8Array(await media.file.arrayBuffer()) })
      }
      setBusy('Subiendo a GitHub…')
      const out = addExerciseToJson(current, d, { path: files[0]?.path ?? null, credit, source })
      const sha = await commit(token, `Panel: nuevo ejercicio ${out.id}`, [
        ...files.map((f) => ({ path: `content/${f.path}`, bytes: f.bytes })),
        { path: 'content/exercises.json', text: out.json },
      ], base)
      setSha(sha)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal labelledBy="ne-title" locked={!!busy} onClose={close}>
        <header className="panel__head panel__head--row">
          <div>
            <h2 id="ne-title">Nuevo ejercicio</h2>
            <p className="muted">Se añade al catálogo y se publica en la app. Cuando acabe de publicarse, recarga el panel y ya podrás ponerlo en las rutinas.</p>
          </div>
          <button type="button" className="btn btn--ghost" onClick={close} disabled={!!busy}>
            Cerrar
          </button>
        </header>

        {!demo && !token ? (
          <TokenBox onReady={() => setTok(getToken())} />
        ) : sha ? (
          <div className="stack">
            {deploy === 'success' ? (
              <p className="banner banner--ok" role="status">
                Publicado. Recarga el panel y ya está en el catálogo y en Rutinas. En los móviles saldrá «Hay una versión nueva».
              </p>
            ) : deploy === 'failure' ? (
              <p className="banner banner--error">La publicación falló en GitHub. Mira la pestaña Actions del repositorio.</p>
            ) : (
              <p className="banner" role="status">
                Guardado en GitHub. Publicando la app… suele tardar 2 o 3 minutos. Puedes cerrar esta ventana.
              </p>
            )}
            <div className="actions">
              <a className="btn btn--ghost" href={`https://github.com/${REPO.owner}/${REPO.name}/actions`} target="_blank" rel="noreferrer">
                Ver en GitHub
              </a>
              {deploy === 'success' && (
                <button type="button" className="btn btn--primary" onClick={() => location.reload()}>
                  Recargar el panel
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="stack">
            <section className="stack">
              <h3>Cómo se ve en la app</h3>
              <div className="seg" role="radiogroup" aria-label="Animación">
                {(
                  [
                    ['source', 'Buscar animación'],
                    ['file', 'Subir mi vídeo o imagen'],
                    ['none', 'Sin animación por ahora'],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={mode === v}
                    className={`seg__btn${mode === v ? ' seg__btn--on' : ''}`}
                    onClick={() => {
                      setMode(v)
                      setMedia({ kind: 'none' })
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {mode === 'source' && <SourceSearch initial="" picked={media.kind === 'source' ? media.ex.id : null} onPick={(ex) => (setError(null), pickSource(ex))} onError={setError} />}
              {mode === 'file' && (
                <>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,image/gif,image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      setBroken(false)
                      if (f) setMedia({ kind: 'file', file: f, url: URL.createObjectURL(f) })
                    }}
                  />
                  {media.kind === 'file' && (
                    <div className="preview">{kindOf(media.file.name) === 'video' ? <video src={media.url} controls muted loop playsInline onError={() => setBroken(true)} /> : <img src={media.url} alt="" onError={() => setBroken(true)} />}</div>
                  )}
                </>
              )}
              {mode === 'none' && <p className="muted small">Saldrá sin animación. Puedes ponérsela luego con «Cambiar foto o animación».</p>}
            </section>

            <section className="stack">
              <h3>Datos</h3>
              <label className="field">
                <span>Nombre (lo que leen; mejor descriptivo y en llano)</span>
                <input value={d.name} maxLength={120} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="P. ej. Polea alta con cuerda: empujar hacia abajo" autoFocus />
              </label>
              <div className="grid3">
                <label className="field">
                  <span>Accesorio</span>
                  <input value={d.accessory ?? ''} maxLength={200} onChange={(e) => setD({ ...d, accessory: e.target.value || null })} placeholder="Cuerda, maneral…" />
                </label>
                <label className="field">
                  <span>Altura de la polea</span>
                  <input value={d.pulleyHeight ?? ''} maxLength={200} onChange={(e) => setD({ ...d, pulleyHeight: e.target.value || null })} placeholder="Arriba del todo…" />
                </label>
                <label className="field">
                  <span>Sube de (kg)</span>
                  <input
                    inputMode="decimal"
                    value={incText}
                    onChange={(e) => {
                      setIncText(e.target.value)
                      const n = Number(e.target.value.replace(',', '.'))
                      setD({ ...d, weightIncrement: e.target.value.trim() === '' ? NaN : n })
                    }}
                  />
                </label>
              </div>
              <MusclePicker value={d.muscles} onChange={(muscles) => setD({ ...d, muscles })} />
              <label className="field">
                <span>Nota (opcional, sale en la tarjeta)</span>
                <input value={d.note ?? ''} maxLength={200} onChange={(e) => setD({ ...d, note: e.target.value || null })} />
              </label>
            </section>

            {error && <p className="banner banner--error">{error}</p>}
            {busy && (
              <p className="banner" role="status">
                {busy}
              </p>
            )}
            {problems.length > 0 && (
              <ul className="muted small list-tight">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            {demo && <p className="banner">En el modo demo no se publica nada: entra con tu cuenta para añadirlo de verdad.</p>}
            <div className="actions">
              {!demo && (
                <button type="button" className="btn btn--ghost" disabled={!!busy} onClick={() => (setToken(null), setTok(null), setError(null))}>
                  Olvidar la clave
                </button>
              )}
              <button type="button" className="btn btn--primary" disabled={demo || problems.length > 0 || !!busy} onClick={save}>
                Añadir y publicar
              </button>
            </div>
          </div>
        )}
    </Modal>
  )
}
