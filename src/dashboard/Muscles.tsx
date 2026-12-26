import { CARDIO_FILTER } from './catalogUtils'
import { MUSCLES, muscleLabel, sortMuscles } from '../logic/muscles'

const ZONES = [...new Set(MUSCLES.map((m) => m.zone))]

/** Etiquetas de solo lectura. El cardio no lleva músculos a propósito: no es que falten. */
export function MuscleTags({ ids, max, cardio }: { ids: readonly string[] | undefined; max?: number; cardio?: boolean }) {
  if (cardio)
    return (
      <span className="mtags">
        <span className="mtag">Cardio</span>
      </span>
    )
  if (!ids?.length) return <span className="mtag mtag--none">Sin músculos</span>
  const shown = max ? ids.slice(0, max) : ids
  return (
    <span className="mtags">
      {shown.map((m) => (
        <span key={m} className="mtag">
          {muscleLabel(m)}
        </span>
      ))}
      {max && ids.length > max && <span className="mtag mtag--more">+{ids.length - max}</span>}
    </span>
  )
}

/** Selector de músculos agrupado por zona (botones que se encienden). */
export function MusclePicker({ value, onChange, label = 'Músculos que trabaja' }: { value: readonly string[]; onChange: (ids: string[]) => void; label?: string }) {
  const toggle = (id: string) => onChange(sortMuscles(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]))
  return (
    <fieldset className="mpick">
      <legend>{label}</legend>
      {ZONES.map((z) => (
        <div key={z} className="mpick__zone">
          <span className="mpick__z">{z}</span>
          <div className="mpick__btns">
            {MUSCLES.filter((m) => m.zone === z).map((m) => (
              <button key={m.id} type="button" className={`mbtn${value.includes(m.id) ? ' mbtn--on' : ''}`} aria-pressed={value.includes(m.id)} onClick={() => toggle(m.id)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  )
}

/** Filtro de una sola fila: "Todos", un músculo o "Cardio" (si hay). */
export function MuscleFilter({ value, onChange, counts }: { value: string | null; onChange: (id: string | null) => void; counts?: Map<string, number> }) {
  return (
    <div className="mfilter" role="radiogroup" aria-label="Filtrar por músculo">
      <button type="button" role="radio" aria-checked={value === null} className={`mbtn${value === null ? ' mbtn--on' : ''}`} onClick={() => onChange(null)}>
        Todos
      </button>
      {[...MUSCLES, ...(counts?.get(CARDIO_FILTER) ? [{ id: CARDIO_FILTER, label: 'Cardio' }] : [])].filter((m) => !counts || counts.get(m.id)).map((m) => (
        <button key={m.id} type="button" role="radio" aria-checked={value === m.id} className={`mbtn${value === m.id ? ' mbtn--on' : ''}`} onClick={() => onChange(value === m.id ? null : m.id)}>
          {m.label}
          {counts && <span className="mbtn__n">{counts.get(m.id)}</span>}
        </button>
      ))}
    </div>
  )
}
