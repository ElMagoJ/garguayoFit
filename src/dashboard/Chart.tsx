/**
 * Evolución de un ejercicio: peso de la 2.ª serie por entreno (en cardio, minutos del día). Una sola serie → sin leyenda;
 * línea de 2px, marcadores de 8px, rejilla tenue, tooltip al pasar el ratón (o con el teclado).
 */
import { useId, useState } from 'react'
import { cardioOf, fmtCardio } from '../logic/cardio'
import { fmtKg } from '../logic/format'
import type { ProgressPoint } from './logic'

const W = 340
const H = 150
const PAD = { l: 40, r: 12, t: 12, b: 24 }
const shortDate = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

function ticks(min: number, max: number): number[] {
  if (min === max) return [min]
  const span = max - min
  const step = [1, 2, 2.5, 5, 10, 20, 25, 50].find((s) => span / s <= 4) ?? 100
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

export function ProgressChart({ title, points, cardio = false, hasWeight = true }: { title: string; points: ProgressPoint[]; cardio?: boolean; hasWeight?: boolean }) {
  const [hover, setHover] = useState<number | null>(null)
  const id = useId()
  if (points.length === 0) return null
  const unit = cardio ? 'min' : hasWeight ? 'kg' : 'repes'
  const val = (p: ProgressPoint) => (cardio ? (p.minutes ?? 0) : hasWeight ? p.weight : p.reps)
  const ws = points.map(val)
  const lo = Math.min(...ws)
  const hi = Math.max(...ws)
  const yMin = Math.max(0, lo - Math.max(2.5, (hi - lo) * 0.15))
  const yMax = hi + Math.max(2.5, (hi - lo) * 0.15)
  const t0 = points[0].date
  const t1 = points.at(-1)!.date
  const x = (t: number) => (t1 === t0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r))
  const y = (w: number) => PAD.t + (1 - (w - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(val(p)).toFixed(1)}`).join('')
  const first = points[0]
  const last = points.at(-1)!
  const diff = val(last) - val(first)
  const h = hover === null ? null : points[hover]

  return (
    <figure className="chart">
      <figcaption>
        <span className="chart__title">{title}</span>
        <span className="chart__delta">
          {fmtKg(val(last))} {unit}{' '}
          <span className={diff > 0 ? 'up' : 'flat'}>{diff > 0 ? `+${fmtKg(diff)} ${unit}` : diff < 0 ? `${fmtKg(diff)} ${unit}` : 'sin cambios'}</span>
        </span>
      </figcaption>
      <div className="chart__plot">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby={`${id}-d`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') setHover((v) => Math.min(points.length - 1, (v ?? -1) + 1))
            if (e.key === 'ArrowLeft') setHover((v) => Math.max(0, (v ?? points.length) - 1))
            if (e.key === 'Escape') setHover(null)
          }}
          onBlur={() => setHover(null)}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const px = ((e.clientX - r.left) / r.width) * W
            let best = 0
            points.forEach((p, i) => {
              if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i
            })
            setHover(best)
          }}
        >
          <desc id={`${id}-d`}>
            {title}: de {fmtKg(val(first))} {unit} el {shortDate(first.date)} a {fmtKg(val(last))} {unit} el {shortDate(last.date)}, {points.length} entrenos.
          </desc>
          {ticks(yMin, yMax).map((v) => (
            <g key={v}>
              <line className="chart__grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
              <text className="chart__axis" x={PAD.l - 6} y={y(v) + 4} textAnchor="end">
                {fmtKg(v)}
              </text>
            </g>
          ))}
          <text className="chart__axis" x={PAD.l} y={H - 6}>
            {shortDate(t0)}
          </text>
          {t1 !== t0 && (
            <text className="chart__axis" x={W - PAD.r} y={H - 6} textAnchor="end">
              {shortDate(t1)}
            </text>
          )}
          {h && <line className="chart__cross" x1={x(h.date)} x2={x(h.date)} y1={PAD.t} y2={H - PAD.b} />}
          <path className="chart__line" d={path} />
          {points.map((p, i) => (
            <circle key={p.date} className="chart__dot" cx={x(p.date)} cy={y(val(p))} r={hover === i ? 5.5 : 4} />
          ))}
        </svg>
        {h && (
          <div className="chart__tip" style={{ left: `${(x(h.date) / W) * 100}%` }} role="status">
            <strong>{new Date(h.date).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}</strong>
            {h.sets.map((s, i) => {
              const c = cardio ? cardioOf(s) : null
              return (
                <span key={i} className={i === 1 && !cardio ? 'ref' : undefined}>
                  {c ? `Tramo ${i + 1}: ${fmtCardio(c)}` : hasWeight ? `Serie ${i + 1}: ${fmtKg(s.weight)} kg × ${s.reps}` : `Serie ${i + 1}: ${s.reps} repes`}
                </span>
              )
            })}
          </div>
        )}
      </div>
    </figure>
  )
}
