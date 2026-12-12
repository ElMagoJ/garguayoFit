import { useState } from 'react'
import { bundledExercises, mediaUrl } from '../content'
import type { ExerciseEdit } from '../logic/remoteContent'
import type { DashboardApi } from './api'
import { MediaEditor } from './MediaEditor'

type Field = 'name' | 'accessory' | 'pulleyHeight' | 'weightIncrement' | 'note'

export function ExercisesTab({ api, edits, onSaved }: { api: DashboardApi; edits: Record<string, ExerciseEdit>; onSaved: () => void }) {
  const [draft, setDraft] = useState<Record<string, ExerciseEdit> | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [mediaFor, setMediaFor] = useState<string | null>(null)
  const current = draft ?? edits

  const value = (id: string, f: Field) => {
    const base = bundledExercises.exercises.find((e) => e.id === id)!
    const e = current[id]
    return e && e[f] !== undefined ? e[f] : base[f]
  }
  const set = (id: string, f: Field, v: string | number | null) => {
    setDraft({ ...current, [id]: { ...current[id], [f]: v } })
    setStatus(null)
  }

  return (
    <div className="stack">
      <section className="panel">
        <header className="panel__head panel__head--row">
          <div>
            <h2>Ejercicios</h2>
            <p className="muted">
              Cambia cómo se llama cada ejercicio, el accesorio, la altura de la polea o cuánto sube el peso en esa máquina. Llega a sus móviles al abrir la app.
              Para cambiar la foto o la animación, pulsa «Cambiar foto o animación» en cada ejercicio: se publica sola en la app.
            </p>
          </div>
          <div className="actions">
            {draft && (
              <button type="button" className="btn btn--ghost" onClick={() => setDraft(null)}>
                Descartar
              </button>
            )}
            <button
              type="button"
              className="btn btn--primary"
              disabled={!draft}
              onClick={async () => {
                const bad = Object.entries(current).find(([, e]) => (e.name !== undefined && !e.name.trim()) || (e.weightIncrement !== undefined && !(e.weightIncrement >= 0 && e.weightIncrement <= 50)))
                if (bad) return setStatus(`Revisa "${bad[0]}": el nombre no puede quedar vacío y el incremento va de 0 a 50 kg.`)
                await api.saveEdits(current)
                setDraft(null)
                setStatus('Guardado.')
                onSaved()
              }}
            >
              Guardar
            </button>
          </div>
        </header>
        {status && (
          <p className="banner" role="status">
            {status}
          </p>
        )}
      </section>
      {mediaFor && <MediaEditor exercise={bundledExercises.exercises.find((x) => x.id === mediaFor)!} onClose={() => setMediaFor(null)} />}
      <div className="excards">
        {bundledExercises.exercises.map((e) => {
          const photo = mediaUrl(e.photo) ?? (e.media.type === 'gif' ? mediaUrl(e.media.src) : null)
          return (
            <article key={e.id} className="excard-d">
              <div className="excard-d__side">
                {photo ? <img src={photo} alt="" className="excard-d__img" /> : <div className="excard-d__img excard-d__img--none">Sin foto</div>}
                <button type="button" className="btn" onClick={() => setMediaFor(e.id)}>
                  Cambiar foto o animación
                </button>
              </div>
              <div className="excard-d__body">
                <code className="muted small">{e.id}</code>
                <label className="field">
                  <span>Nombre (lo que leen)</span>
                  <input value={String(value(e.id, 'name') ?? '')} onChange={(ev) => set(e.id, 'name', ev.target.value)} />
                </label>
                <div className="grid2">
                  <label className="field">
                    <span>Accesorio</span>
                    <input value={String(value(e.id, 'accessory') ?? '')} onChange={(ev) => set(e.id, 'accessory', ev.target.value || null)} />
                  </label>
                  <label className="field">
                    <span>Altura de la polea</span>
                    <input value={String(value(e.id, 'pulleyHeight') ?? '')} onChange={(ev) => set(e.id, 'pulleyHeight', ev.target.value || null)} />
                  </label>
                  <label className="field">
                    <span>Sube de (kg)</span>
                    <input type="number" min={0} step="any" value={Number.isNaN(Number(value(e.id, 'weightIncrement'))) ? '' : Number(value(e.id, 'weightIncrement'))} onChange={(ev) => set(e.id, 'weightIncrement', ev.target.value.trim() === '' ? NaN : Number(ev.target.value))} />
                  </label>
                </div>
                <label className="field">
                  <span>Nota</span>
                  <input value={String(value(e.id, 'note') ?? '')} onChange={(ev) => set(e.id, 'note', ev.target.value || null)} />
                </label>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
