import { Minus, Plus } from 'lucide-react'
import { fmtKg, parseTyped } from '../logic/format'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  label: string
  value: number
  display: string
  unit?: string
  step: number
  min?: number
  max?: number
  /** Admite decimales al escribirlo (peso) o solo enteros (veces). */
  decimals?: boolean
  onChange: (next: number) => void
  /** Se ha escrito un número fuera de los límites (no se guarda). */
  onReject?: () => void
}

/** Botón que actúa al apoyar el dedo y repite si se mantiene pulsado. */
function RepeatButton({ label, disabled, onStep, children }: { label: string; disabled: boolean; onStep: () => void; children: ReactNode }) {
  const timers = useRef<{ t?: number; i?: number }>({})
  const stop = () => {
    window.clearTimeout(timers.current.t)
    window.clearInterval(timers.current.i)
  }
  useEffect(() => () => stop(), [])
  // Un botón desactivado puede no recibir pointerup: si se llega al límite, se para aquí.
  useEffect(() => {
    if (disabled) stop()
  }, [disabled])

  return (
    <button
      type="button"
      className="stepper__btn"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        onStep()
        stop()
        timers.current.t = window.setTimeout(() => {
          timers.current.i = window.setInterval(onStep, 110)
        }, 450)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // Teclado / lector de pantalla (click sin puntero).
      onClick={(e) => e.detail === 0 && onStep()}
    >
      {children}
    </button>
  )
}

/**
 * Botones +/− enormes. Mantener pulsado repite (para subir de 0 a 40 kg sin 16 toques).
 * El valor cambia al apoyar el dedo, no al levantarlo, para que se sienta inmediato.
 * Tocar el número abre el teclado numérico para escribirlo (100 kg, o un peso que no
 * es múltiplo del incremento); los +/− quedan para retocar.
 */
export function Stepper({ label, value, display, unit, step, min = 0, max = 999, decimals = false, onChange, onReject }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [rejected, setRejected] = useState(false)
  // Lo que se está escribiendo, o null si no se escribe. Va en un ref porque la repetición de los
  // botones guarda la función del primer toque y volvería a aplicarlo en cada paso.
  const typing = useRef<string | null>(null)
  const type = (text: string) => {
    typing.current = text
    setDraft(text)
  }
  // El valor más reciente, para que la repetición no trabaje con uno viejo.
  const latest = useRef(value)
  useLayoutEffect(() => {
    latest.current = value
  }, [value])

  /** Guarda lo escrito (una sola vez) y cierra el campo. Devuelve false si está fuera de los límites. */
  const commit = () => {
    if (typing.current === null) return true
    const n = parseTyped(typing.current, decimals)
    typing.current = null
    setEditing(false)
    if (n === null || n === latest.current) return true
    if (n < min || n > max) {
      setRejected(true)
      onReject?.()
      return false
    }
    latest.current = n
    onChange(n)
    return true
  }

  const apply = (dir: 1 | -1) => {
    // Tocar + con el teclado abierto: primero vale lo escrito y luego se suma.
    if (!commit()) return
    const next = Math.round((latest.current + dir * step) * 100) / 100
    if (next < min || next > max) return
    latest.current = next
    setRejected(false)
    onChange(next)
    navigator.vibrate?.(8)
  }

  return (
    <div className="stepper" role="group" aria-label={label}>
      {/* La unidad va en la etiqueta: junto al número no cabe "102,5 kg" en un móvil de 360 px. */}
      <span className={`stepper__label${rejected ? ' stepper__label--bad' : ''}`} role={rejected ? 'alert' : undefined}>
        {rejected ? `${label}: entre ${fmtKg(min)} y ${fmtKg(max)}${unit ? ` ${unit}` : ''}` : unit ? `${label} en ${unit}` : label}
      </span>
      <div className="stepper__row">
        <RepeatButton label={`Bajar ${label.toLowerCase()}`} disabled={value - step < min} onStep={() => apply(-1)}>
          <Minus size={34} strokeWidth={3} />
        </RepeatButton>
        {editing ? (
          <input
            className="stepper__input"
            type="text"
            inputMode={decimals ? 'decimal' : 'numeric'}
            enterKeyHint="done"
            autoFocus
            aria-label={unit ? `${label} en ${unit}` : label}
            value={draft}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => type(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                typing.current = null
                setEditing(false)
              }
            }}
            onBlur={commit}
          />
        ) : (
          <button
            type="button"
            className="stepper__value"
            aria-label={`${unit ? `${display} ${unit}` : display}. Tocar para escribir`}
            onClick={() => {
              setRejected(false)
              type(display)
              setEditing(true)
            }}
          >
            <span className="stepper__num">{display}</span>
          </button>
        )}
        <RepeatButton label={`Subir ${label.toLowerCase()}`} disabled={value + step > max} onStep={() => apply(1)}>
          <Plus size={34} strokeWidth={3} />
        </RepeatButton>
      </div>
    </div>
  )
}
