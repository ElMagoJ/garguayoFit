import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'

interface Props {
  label: string
  value: number
  display: string
  unit?: string
  step: number
  min?: number
  max?: number
  onChange: (next: number) => void
}

/**
 * Botones +/− enormes. Mantener pulsado repite (para subir de 0 a 40 kg sin 16 toques).
 * El valor cambia al apoyar el dedo, no al levantarlo, para que se sienta inmediato.
 */
export function Stepper({ label, value, display, unit, step, min = 0, max = 999, onChange }: Props) {
  const valueRef = useRef(value)
  valueRef.current = value
  const timers = useRef<{ t?: number; i?: number }>({})

  const stop = () => {
    window.clearTimeout(timers.current.t)
    window.clearInterval(timers.current.i)
  }
  useEffect(() => stop, [])

  const apply = (dir: 1 | -1) => {
    const next = Math.round((valueRef.current + dir * step) * 100) / 100
    if (next < min || next > max) return
    valueRef.current = next
    onChange(next)
    navigator.vibrate?.(8)
  }

  const press = (dir: 1 | -1) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return
      apply(dir)
      stop()
      timers.current.t = window.setTimeout(() => {
        timers.current.i = window.setInterval(() => apply(dir), 110)
      }, 450)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    // Teclado / lector de pantalla (click sin puntero).
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) apply(dir)
    },
  })

  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="stepper__label">{label}</span>
      <div className="stepper__row">
        <button type="button" className="stepper__btn" aria-label={`Bajar ${label.toLowerCase()}`} disabled={value - step < min} {...press(-1)}>
          <Minus size={34} strokeWidth={3} />
        </button>
        <output className="stepper__value" aria-live="polite">
          <span className="stepper__num">{display}</span>
          {unit && <span className="stepper__unit">{unit}</span>}
        </output>
        <button type="button" className="stepper__btn" aria-label={`Subir ${label.toLowerCase()}`} disabled={value + step > max} {...press(1)}>
          <Plus size={34} strokeWidth={3} />
        </button>
      </div>
    </div>
  )
}
