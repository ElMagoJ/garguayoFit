import { Check, ChevronDown, RotateCcw, X } from 'lucide-react'
import type { SetRow } from '../db/schema'
import { fmtKg } from '../logic/format'
import { Stepper } from './Stepper'

interface Props {
  set: SetRow
  total: number
  expanded: boolean
  weightStep: number
  repRange: [number, number]
  /** Veces a partir de las que toca subir el peso (10 por defecto). */
  progressAt: number
  /** Esta misma serie la última vez que se hizo el ejercicio. */
  previous?: SetRow | null
  previousWhen?: string | null
  /** Lo que propone la app para hoy en esta serie (una vez más, o el peso nuevo si toca subir). */
  target?: { weight: number; reps: number } | null
  /** Hace un mes o más que no se hace: hoy se propone lo mismo. */
  afterBreak?: boolean
  /** Solo en las series de más sin hacer: quitarla. */
  onRemove?: () => void
  onExpand: () => void
  onChange: (patch: { weight?: number; reps?: number }) => void
  onDone: () => void
  onUndo: () => void
}

const summary = (s: SetRow, hasWeight: boolean) =>
  hasWeight ? `${fmtKg(s.weight)} kg y ${s.reps} repes` : `${s.reps} repes`

const line = (weight: number, reps: number, hasWeight: boolean) =>
  hasWeight ? `${fmtKg(weight)}\u00a0kg × ${reps}` : `${reps}\u00a0${reps === 1 ? 'repe' : 'repes'}`

function goalLabel(prev: SetRow, target: { weight: number; reps: number }, hasWeight: boolean, afterBreak: boolean) {
  if (afterBreak) return 'Tras el descanso, lo mismo'
  if (hasWeight && target.weight > prev.weight) return 'Hoy sube el peso'
  if (target.reps > prev.reps) return 'Hoy intenta'
  return 'Hoy, igual o más'
}

export function SetBlock({ set, total, expanded, weightStep, repRange, progressAt, previous, previousWhen, target, afterBreak = false, onRemove, onExpand, onChange, onDone, onUndo }: Props) {
  const n = set.setIndex + 1
  const hasWeight = weightStep > 0

  if (set.done) {
    return (
      <div className="set set--done">
        <span className="set__tick" aria-hidden>
          <svg viewBox="0 0 24 24" width="30" height="30">
            <path className="set__tick-path" d="M5 12.5 L10 17.5 L19 7" />
          </svg>
        </span>
        <div className="set__text">
          <span className="set__title">Serie {n} hecha</span>
          <span className="set__summary">{summary(set, hasWeight)}</span>
        </div>
        <button type="button" className="set__undo" onClick={onUndo} aria-label={`Desmarcar la serie ${n}`}>
          <RotateCcw size={26} strokeWidth={2.5} />
        </button>
      </div>
    )
  }

  if (!expanded) {
    return (
      <button type="button" className="set set--pending" onClick={onExpand}>
        <span className="set__dot" aria-hidden>
          {n}
        </span>
        <span className="set__text">
          <span className="set__title">Serie {n}</span>
          <span className="set__summary">{summary(set, hasWeight)}</span>
        </span>
        <ChevronDown size={28} aria-hidden />
      </button>
    )
  }

  return (
    <section className="set set--open" aria-label={`Serie ${n} de ${total}`}>
      <h3 className="set__heading">
        Serie {n} <span className="set__of">de {total}</span>
      </h3>
      {previous && (
        <div className="set__prev">
          <div className="set__prev-row">
            <span className="set__prev-label">
              La última vez
              {previousWhen && <span className="set__prev-when">{previousWhen}</span>}
            </span>
            <span className="set__prev-value">{line(previous.weight, previous.reps, hasWeight)}</span>
          </div>
          {target && (
            <div className="set__prev-row set__prev-row--goal">
              <span className="set__prev-label">{goalLabel(previous, target, hasWeight, afterBreak)}</span>
              <span className="set__prev-value">{line(target.weight, target.reps, hasWeight)}</span>
            </div>
          )}
        </div>
      )}
      {hasWeight && (
        <Stepper label="Peso" unit="kg" value={set.weight} display={fmtKg(set.weight)} step={weightStep} max={500} decimals onChange={(weight) => onChange({ weight })} />
      )}
      <Stepper label="Repes" value={set.reps} display={String(set.reps)} step={1} min={1} max={100} onChange={(reps) => onChange({ reps })} />
      {hasWeight ? (
        set.reps >= progressAt ? (
          <p className="set__hint set__hint--up">{progressAt} o más repes: la próxima vez sube el peso</p>
        ) : (
          <p className="set__hint">Objetivo: llegar a {progressAt} repes para subir el peso</p>
        )
      ) : (
        <p className="set__hint">
          Objetivo: entre {repRange[0]} y {repRange[1]} repes
        </p>
      )}
      <button type="button" className="btn btn--done btn--block btn--xl set__done" onClick={onDone}>
        <Check size={40} strokeWidth={3.5} aria-hidden />
        Hecha
      </button>
      {onRemove && (
        <button type="button" className="link-btn set__remove" onClick={onRemove}>
          <X size={24} aria-hidden />
          Quitar esta serie
        </button>
      )}
    </section>
  )
}
