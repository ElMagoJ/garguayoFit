import { useMemo, useRef, useState } from 'react'
import { BackBar } from '../components/BackBar'
import { allExercises, mediaUrl } from '../content'
import { isCardio } from '../logic/cardio'
import type { Exercise } from '../logic/contentSchema'
import { MUSCLES } from '../logic/muscles'

const thumb = (e: Exercise) => mediaUrl(e.photo) ?? (e.media.type === 'gif' ? mediaUrl(e.media.src) : mediaUrl(e.media.poster))

/** Filtro aparte de los músculos: el cardio no tiene ninguno asignado. */
const CARDIO = 'cardio'

/**
 * Elegir un ejercicio del catálogo para hoy: botones grandes por músculo y fichas con foto.
 * Sin teclado (hay buscador, pero no hace falta usarlo).
 */
export function ExerciseChooser({ title, exclude, showSamples, onPick, onBack }: { title: string; exclude: string[]; showSamples: boolean; onPick: (id: string) => void; onBack: () => void }) {
  const [muscle, setMuscle] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const results = useRef<HTMLDivElement>(null)
  // Los botones de músculo llenan la pantalla de un móvil pequeño: al elegir, se baja a los ejercicios.
  const choose = (m: string | null) => {
    setMuscle(m)
    if (m) results.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const showAll = () => {
    setQ('')
    choose(null)
  }
  const pool = useMemo(() => allExercises().filter((e) => !exclude.includes(e.id) && (showSamples || !e.sample)), [exclude, showSamples])
  const chips = [
    ...MUSCLES.filter((m) => pool.some((e) => e.muscles?.includes(m.id))),
    ...(pool.some(isCardio) ? [{ id: CARDIO, label: 'Cardio' }] : []),
  ]
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const words = norm(q).split(/\s+/).filter(Boolean)
  const zones = (e: Exercise) => (isCardio(e) ? 'cardio' : MUSCLES.filter((m) => e.muscles?.includes(m.id)).map((m) => m.label).join(' '))
  const list = pool.filter((e) => (!muscle || (muscle === CARDIO ? isCardio(e) : e.muscles?.includes(muscle))) && words.every((w) => norm(`${e.name} ${e.accessory ?? ''} ${zones(e)}`).includes(w)))

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="chooser-title">
      <div className="screen chooser">
        <BackBar onBack={onBack} />
        <h1 id="chooser-title" className="chooser__title">
          {title}
        </h1>
        <p className="chooser__sub">Solo para hoy. Tu rutina no cambia.</p>
        <div className="chooser__muscles" role="radiogroup" aria-label="Elige la zona">
          <button type="button" role="radio" aria-checked={muscle === null} className={`mchip${muscle === null ? ' mchip--on' : ''}`} onClick={showAll}>
            Todos
          </button>
          {chips.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={muscle === m.id} className={`mchip${muscle === m.id ? ' mchip--on' : ''}`} onClick={() => choose(muscle === m.id ? null : m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <div ref={results} className="chooser__results">
        <input className="chooser__search" type="search" placeholder="Buscar por nombre" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
        {list.length === 0 ? (
          <>
            <p className="chooser__empty">No hay ningún ejercicio así.</p>
            <button type="button" className="btn btn--quiet btn--block" onClick={showAll}>
              Ver todos
            </button>
          </>
        ) : (
          <ul className="chooser__list">
            {list.map((e) => {
              const img = thumb(e)
              return (
                <li key={e.id}>
                  <button type="button" className="pick card" onClick={() => onPick(e.id)}>
                    {img ? <img src={img} alt="" className="pick__img" loading="lazy" /> : e.media.type === 'video' && e.media.src ? <video src={mediaUrl(e.media.src)!} className="pick__img" preload="metadata" muted playsInline aria-hidden /> : <span className="pick__img pick__img--none" />}
                    <span className="pick__name">{e.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        </div>
      </div>
    </div>
  )
}
