import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { bundledExercises } from '../content'
import { isCardio } from '../logic/cardio'
import { applyEdit, type ExerciseEdit } from '../logic/remoteContent'
import type { DashboardApi } from './api'
import { filterExercises, muscleCounts, thumbOf } from './catalogUtils'
import { MediaEditor } from './MediaEditor'
import { MuscleFilter, MusclePicker, MuscleTags } from './Muscles'
import { NewExercise } from './NewExercise'

type Field = 'name' | 'accessory' | 'pulleyHeight' | 'weightIncrement' | 'note' | 'muscles'

export type CatalogDraft = Record<string, ExerciseEdit> | null

export function ExercisesTab({
  api,
  edits,
  draft,
  setDraft,
  onSaved,
}: {
  api: DashboardApi
  edits: Record<string, ExerciseEdit>
  /** Cambios sin guardar: viven en el panel, para no perderse al cambiar de pestaña. */
  draft: CatalogDraft
  setDraft: Dispatch<SetStateAction<CatalogDraft>>
  onSaved: (edits: Record<string, ExerciseEdit>) => void
}) {
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [mediaFor, setMediaFor] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const [samples, setSamples] = useState(false)
  const current = draft ?? edits

  const catalog = useMemo(() => bundledExercises.exercises.map((e) => applyEdit(e, current[e.id])), [current])
  const shown = catalog.filter((e) => samples || !e.sample)
  const matches = new Set(filterExercises(shown, q, muscle).map((e) => e.id))
  // El que se está editando no desaparece aunque deje de cumplir el filtro.
  const visible = shown.filter((e) => matches.has(e.id) || e.id === open)
  const counts = useMemo(() => muscleCounts(catalog.filter((x) => samples || !x.sample)), [catalog, samples])

  const value = (id: string, f: Field) => {
    const base = bundledExercises.exercises.find((e) => e.id === id)!
    const e = current[id]
    return e && e[f] !== undefined ? e[f] : base[f]
  }
  const set = (id: string, f: Field, v: string | number | string[] | null) => {
    setDraft({ ...current, [id]: { ...current[id], [f]: v } })
    setStatus(null)
  }
  const changed = draft ? Object.keys(draft).filter((id) => JSON.stringify(draft[id]) !== JSON.stringify(edits[id])) : []

  return (
    <div className="stack">
      <section className="panel">
        <header className="panel__head panel__head--row">
          <div>
            <h2>Catálogo de ejercicios</h2>
            <p className="muted">
              Los cambios de nombre, accesorio, polea, lo que sube y músculos llegan a sus móviles al abrir la app. Los ejercicios nuevos y las animaciones se publican en la
              app (2-3 minutos).
            </p>
          </div>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setCreating(true)}>
              + Nuevo ejercicio
            </button>
            {draft && (
              <button type="button" className="btn btn--ghost" disabled={saving} onClick={() => (setDraft(null), setStatus(null))}>
                Descartar
              </button>
            )}
            <button
              type="button"
              className="btn btn--primary"
              disabled={!draft || changed.length === 0 || saving}
              onClick={async () => {
                const bad = Object.entries(current).find(
                  ([, e]) =>
                    (e.name !== undefined && (!e.name.trim() || e.name.length > 120)) ||
                    [e.accessory, e.pulleyHeight, e.note].some((x) => (x?.length ?? 0) > 200) || (e.weightIncrement !== undefined && !(e.weightIncrement >= 0 && e.weightIncrement <= 50)),
                )
                if (bad)
                  return setStatus({ kind: 'error', text: `Revisa «${catalog.find((x) => x.id === bad[0])?.name || bad[0]}»: el nombre no puede quedar vacío ni pasar de 120 letras (los demás textos, 200), y lo que sube va de 0 a 50 kg.` })
                setSaving(true)
                try {
                  await api.saveEdits(current)
                  onSaved(current)
                  // Lo que se haya cambiado mientras se guardaba sigue pendiente.
                  setDraft((d) => (d === current ? null : d))
                  setStatus({ kind: 'ok', text: 'Guardado.' })
                } catch (e) {
                  setStatus({ kind: 'error', text: `No se pudo guardar: ${(e as Error).message}` })
                } finally {
                  setSaving(false)
                }
              }}
            >
              {saving ? 'Guardando…' : changed.length ? `Guardar (${changed.length})` : 'Guardar'}
            </button>
          </div>
        </header>
        {status && (
          <p className={`banner banner--${status.kind}`} role="status">
            {status.text}
          </p>
        )}
        <div className="catfilters">
          <input className="search" type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en el catálogo" />
          <MuscleFilter value={muscle} onChange={setMuscle} counts={counts} />
          <label className="check small">
            <input type="checkbox" checked={samples} onChange={(e) => setSamples(e.target.checked)} /> Ver los de ejemplo
          </label>
        </div>
      </section>

      {mediaFor && <MediaEditor exercise={bundledExercises.exercises.find((x) => x.id === mediaFor)!} demo={api.mode === 'demo'} onClose={() => setMediaFor(null)} />}
      {creating && <NewExercise demo={api.mode === 'demo'} onClose={() => setCreating(false)} />}

      {visible.length === 0 && <p className="muted">Ningún ejercicio con ese filtro.</p>}
      <ul className="catlist">
        {visible.map((e) => {
          const img = thumbOf(e)
          const isOpen = open === e.id
          return (
            <li key={e.id} className={`cat${isOpen ? ' cat--open' : ''}${changed.includes(e.id) ? ' cat--dirty' : ''}`}>
              <button type="button" className="cat__row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                {img ? <img src={img} alt="" className="cat__img" loading="lazy" /> : <span className="cat__img cat__img--none">Sin imagen</span>}
                <span className="cat__main">
                  <span className="cat__name">{e.name}</span>
                  <span className="cat__meta muted small">
                    {[e.accessory, e.pulleyHeight, isCardio(e) ? 'cardio' : e.weightIncrement ? `sube de ${String(e.weightIncrement).replace('.', ',')} kg` : 'sin peso'].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <MuscleTags ids={e.muscles} cardio={isCardio(e)} />
                <span className="cat__chev" aria-hidden="true">
                  {isOpen ? '▴' : '▾'}
                </span>
              </button>
              {isOpen && (
                <div className="cat__edit">
                  <div className="cat__side">
                    {img && <img src={img} alt="" className="cat__big" />}
                    <button type="button" className="btn" onClick={() => setMediaFor(e.id)}>
                      Cambiar foto o animación
                    </button>
                    <code className="muted small">{e.id}</code>
                  </div>
                  <div className="stack">
                    <label className="field">
                      <span>Nombre (lo que leen)</span>
                      <input maxLength={120} value={String(value(e.id, 'name') ?? '')} onChange={(ev) => set(e.id, 'name', ev.target.value)} />
                    </label>
                    <div className="grid3">
                      <label className="field">
                        <span>Accesorio</span>
                        <input maxLength={200} value={String(value(e.id, 'accessory') ?? '')} onChange={(ev) => set(e.id, 'accessory', ev.target.value || null)} />
                      </label>
                      <label className="field">
                        <span>Altura de la polea</span>
                        <input maxLength={200} value={String(value(e.id, 'pulleyHeight') ?? '')} onChange={(ev) => set(e.id, 'pulleyHeight', ev.target.value || null)} />
                      </label>
                      {!isCardio(e) && (
                        <label className="field">
                          <span>Sube de (kg)</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={Number.isNaN(Number(value(e.id, 'weightIncrement'))) ? '' : Number(value(e.id, 'weightIncrement'))}
                            onChange={(ev) => set(e.id, 'weightIncrement', ev.target.value.trim() === '' ? NaN : Number(ev.target.value))}
                          />
                        </label>
                      )}
                    </div>
                    {!isCardio(e) && <MusclePicker value={(value(e.id, 'muscles') as string[] | undefined) ?? []} onChange={(m) => set(e.id, 'muscles', m)} />}
                    <label className="field">
                      <span>Nota</span>
                      <input maxLength={200} value={String(value(e.id, 'note') ?? '')} onChange={(ev) => set(e.id, 'note', ev.target.value || null)} />
                    </label>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
