import { Check, ChevronDown, RotateCcw, X } from 'lucide-react'
import { useRef } from 'react'
import type { SetRow } from '../db/schema'
import { CARDIO_LIMITS, cardioOf, DEFAULT_CARDIO, fmtCardio, fmtNum, type CardioValues } from '../logic/cardio'
import { fmtKg } from '../logic/format'
import { Stepper } from './Stepper'

interface Props {
  set: SetRow
  /** Número que se enseña (1.ª, 2.ª…): su sitio en la lista, sin huecos si se quitó alguna. */
  n: number
  total: number
  expanded: boolean
  /** Andar en cinta: minutos, velocidad e inclinación en vez de peso y repes («tramo» en vez de «serie»). */
  cardio?: boolean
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
  onChange: (patch: { weight?: number; reps?: number } & Partial<CardioValues>) => void
  onDone: () => void
  onUndo: () => void
}

const repes = (n: number) => `${n}\u00a0${n === 1 ? 'repe' : 'repes'}`
const summary = (s: SetRow, hasWeight: boolean) => (hasWeight ? `${fmtKg(s.weight)} kg y ${repes(s.reps)}` : repes(s.reps))

const line = (weight: number, reps: number, hasWeight: boolean) => (hasWeight ? `${fmtKg(weight)}\u00a0kg × ${reps}` : repes(reps))

function goalLabel(prev: SetRow, target: { weight: number; reps: number }, hasWeight: boolean, afterBreak: boolean) {
  if (afterBreak) return 'Tras el descanso, lo mismo'
  if (hasWeight && target.weight > prev.weight) return 'Hoy sube el peso'
  if (target.weight < prev.weight) return 'Hoy toca'
  if (target.reps > prev.reps) return 'Hoy intenta'
  return 'Hoy, igual o más'
}

export function SetBlock({ set, n, total, expanded, cardio = false, weightStep, repRange, progressAt, previous, previousWhen, target, afterBreak = false, onRemove, onExpand, onChange, onDone: markDone, onUndo }: Props) {
  // Si al tocar «Hecho» lo que se estaba escribiendo no vale (55 por 5,5), ese toque no marca:
  // así se ve el aviso en vez de guardarse el número de antes.
  const justRejected = useRef(false)
  const onReject = () => {
    justRejected.current = true
  }
  // El orden al tocar es: apoyar el dedo, cerrarse el campo (y rechazarse) y el clic.
  const onDonePress = () => {
    justRejected.current = false
  }
  const onDone = () => {
    if (!justRejected.current) markDone()
    justRejected.current = false
  }
  const hasWeight = weightStep > 0
  // Si a la fila le faltan los datos de cardio, se parte de los de siempre.
  const v = cardioOf(set) ?? DEFAULT_CARDIO
  const text = cardio ? fmtCardio(v) : summary(set, hasWeight)
  const previousCardio = cardio ? cardioOf(previous) : null
  // Con un solo tramo no se numera: «Tramo 1 de 1» no dice nada.
  const single = cardio && total === 1

  if (set.done) {
    return (
      <div className={`set set--done${cardio ? ' set--cardio' : ''}`}>
        <span className="set__tick" aria-hidden>
          <svg viewBox="0 0 24 24" width="30" height="30">
            <path className="set__tick-path" d="M5 12.5 L10 17.5 L19 7" />
          </svg>
        </span>
        <div className="set__text">
          <span className="set__title">{single ? 'Hecho' : cardio ? `Tramo ${n} hecho` : `Serie ${n} hecha`}</span>
          <span className="set__summary">{text}</span>
        </div>
        <button type="button" className="set__undo" onClick={onUndo} aria-label={single ? 'Desmarcar el tramo' : `Desmarcar ${cardio ? 'el tramo' : 'la serie'} ${n}`}>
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
          <span className="set__title">
            {cardio ? 'Tramo' : 'Serie'} {n}
          </span>
          <span className="set__summary">{text}</span>
        </span>
        <ChevronDown size={28} aria-hidden />
      </button>
    )
  }

  if (cardio) {
    return (
      <section className="set set--open" aria-label={single ? 'Lo de hoy' : `Tramo ${n} de ${total}`}>
        <h3 className="set__heading">
          {single ? (
            'Lo de hoy'
          ) : (
            <>
              Tramo {n} <span className="set__of">de {total}</span>
            </>
          )}
        </h3>
        {previousCardio && (
          <div className="set__prev">
            <div className="set__prev-row set__prev-row--cardio">
              <span className="set__prev-label">La última vez{previousWhen && `, ${previousWhen}`}</span>
              <span className="set__prev-value">{fmtCardio(previousCardio)}</span>
            </div>
          </div>
        )}
        <Stepper label="Duración" unit="minutos" value={v.minutes} display={fmtNum(v.minutes)} {...CARDIO_LIMITS.minutes} decimals onReject={onReject} onChange={(minutes) => onChange({ minutes })} />
        <Stepper label="Velocidad" unit="km/h" value={v.speed} display={fmtNum(v.speed)} {...CARDIO_LIMITS.speed} decimals onReject={onReject} onChange={(speed) => onChange({ speed })} />
        <Stepper label="Inclinación" unit="%" value={v.incline} display={fmtNum(v.incline)} {...CARDIO_LIMITS.incline} decimals onReject={onReject} onChange={(incline) => onChange({ incline })} />
        <button type="button" className="btn btn--done btn--block btn--xl set__done" onPointerDown={onDonePress} onClick={onDone}>
          <Check size={40} strokeWidth={3.5} aria-hidden />
          Hecho
        </button>
        {onRemove && (
          <button type="button" className="link-btn set__remove" onClick={onRemove}>
            <X size={24} aria-hidden />
            Quitar este tramo
          </button>
        )}
      </section>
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
        <Stepper label="Peso" unit="kg" value={set.weight} display={fmtKg(set.weight)} step={weightStep} max={500} decimals onReject={onReject} onChange={(weight) => onChange({ weight })} />
      )}
      <Stepper label="Repes" value={set.reps} display={String(set.reps)} step={1} min={1} max={100} onReject={onReject} onChange={(reps) => onChange({ reps })} />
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
      <button type="button" className="btn btn--done btn--block btn--xl set__done" onPointerDown={onDonePress} onClick={onDone}>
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
