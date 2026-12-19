import { useEffect, useMemo, useRef, useState } from 'react'
import type { Exercise } from '../logic/contentSchema'
import { filterExercises, thumbOf } from './catalogUtils'
import { MuscleFilter, MuscleTags } from './Muscles'

/** Ventana para elegir un ejercicio del catálogo: buscador, filtro por músculo y miniaturas. */
export function ExercisePicker({
  catalog,
  taken,
  current,
  title,
  onPick,
  onClose,
  onCreate,
}: {
  catalog: Exercise[]
  /** Ejercicios que ya están en el día (no se pueden repetir). */
  taken: string[]
  current?: string
  title: string
  onPick: (id: string) => void
  onClose: () => void
  onCreate?: () => void
}) {
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const real = useMemo(() => catalog.filter((e) => !e.sample || e.id === current), [catalog, current])
  const [showSamples, setShowSamples] = useState(false)
  const base = showSamples ? catalog : real
  const list = useMemo(() => filterExercises(base, q, muscle), [base, q, muscle])
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of filterExercises(base, q, null)) for (const x of e.muscles ?? []) m.set(x, (m.get(x) ?? 0) + 1)
    return m
  }, [base, q])

  useEffect(() => {
    input.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="xp-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__box modal__box--wide">
        <header className="panel__head panel__head--row">
          <h2 id="xp-title">{title}</h2>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cerrar
          </button>
        </header>
        <input
          ref={input}
          className="search"
          type="search"
          placeholder="Buscar por nombre o accesorio…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            const first = list.find((x) => !taken.includes(x.id) || x.id === current)
            if (e.key === 'Enter' && first) onPick(first.id)
          }}
          aria-label="Buscar ejercicio"
        />
        <MuscleFilter value={muscle} onChange={setMuscle} counts={counts} />
        {list.length === 0 ? (
          <p className="muted">Ningún ejercicio con eso.{onCreate && ' ¿Lo creas?'}</p>
        ) : (
          <ul className="xpgrid">
            {list.map((e) => {
              const isTaken = taken.includes(e.id) && e.id !== current
              const img = thumbOf(e)
              return (
                <li key={e.id}>
                  <button type="button" className={`xp${e.id === current ? ' xp--on' : ''}`} disabled={isTaken} onClick={() => onPick(e.id)}>
                    {img ? <img src={img} alt="" loading="lazy" className="xp__img" /> : <span className="xp__img xp__img--none">Sin imagen</span>}
                    <span className="xp__body">
                      <span className="xp__name">{e.name}</span>
                      <MuscleTags ids={e.muscles} max={3} />
                      {isTaken && <span className="muted small">Ya está en este día</span>}
                      {e.id === current && <span className="small xp__now">El de ahora</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <footer className="actions actions--split">
          <label className="check small">
            <input type="checkbox" checked={showSamples} onChange={(e) => setShowSamples(e.target.checked)} /> Ver también los de ejemplo
          </label>
          {onCreate && (
            <button type="button" className="btn" onClick={onCreate}>
              + Crear un ejercicio nuevo
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
