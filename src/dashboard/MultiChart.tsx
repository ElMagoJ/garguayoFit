/**
 * Evolución de un ejercicio para varias personas: peso de la serie que decide en cada entreno
 * (o minutos del día en cardio: quien llama pone el valor en `ref.weight` y la unidad en `unit`).
 * Una línea por persona (color fijo por persona, nunca por orden), leyenda arriba y nombre al final
 * de cada línea, rejilla tenue, tooltip con cruz al pasar el ratón o con las flechas del teclado.
 */
import { useId, useState } from 'react'
import { fmtKg } from '../logic/format'
import type { ExerciseSession, SetLite } from './insights'

export interface Series {
  id: string
  name: string
  color: string
  points: ExerciseSession[]
}

const W = 760
const H = 280
const PAD = { l: 48, r: 86, t: 30, b: 30 }
const shortDate = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
const longDate = (t: number) => new Date(t).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })

/** Día 1 de cada mes entre dos fechas, para marcar el eje de tiempo. */
function monthStarts(t0: number, t1: number): number[] {
  const out: number[] = []
  const d = new Date(t0)
  d.setDate(1)
  d.setHours(0, 0, 0, 0)
  for (d.setMonth(d.getMonth() + 1); d.getTime() < t1; d.setMonth(d.getMonth() + 1)) out.push(d.getTime())
  return out
}

function ticks(min: number, max: number): number[] {
  if (min === max) return [min]
  const span = max - min
  const step = [1, 2, 2.5, 5, 10, 20, 25, 50].find((s) => span / s <= 5) ?? 100
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

interface Props {
  title: string
  series: Series[]
  unit?: string
  /** Texto de cada serie en el tooltip. */
  setText?: (s: SetLite, i: number) => string
}

const kgText = (s: SetLite, i: number) => `Serie ${i + 1}: ${fmtKg(s.weight)} kg × ${s.reps}`

export function MultiChart({ title, series, unit = 'kg', setText = kgText }: Props) {
  const id = useId()
  const [hover, setHover] = useState<{ s: number; p: number } | null>(null)
  const live = series.filter((s) => s.points.length > 0)
  if (live.length === 0) return null

  const all = live.flatMap((s) => s.points)
  const ws = all.map((p) => p.ref.weight)
  const lo = Math.min(...ws)
  const hi = Math.max(...ws)
  const yMin = Math.max(0, lo - Math.max(2.5, (hi - lo) * 0.12))
  const yMax = hi + Math.max(2.5, (hi - lo) * 0.12)
  const t0 = Math.min(...all.map((p) => p.date))
  const t1 = Math.max(...all.map((p) => p.date))
  const x = (t: number) => (t1 === t0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r))
  const y = (w: number) => PAD.t + (1 - (w - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b)

  // Nombres al final de cada línea, separados para que no se pisen.
  const ends = live.map((s, i) => ({ i, y: y(s.points.at(-1)!.ref.weight) })).sort((a, b) => a.y - b.y)
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 16) ends[k].y = ends[k - 1].y + 16
  const endY = new Map(ends.map((e) => [e.i, e.y]))

  const flat = live.flatMap((s, si) => s.points.map((p, pi) => ({ si, pi, x: x(p.date), y: y(p.ref.weight) })))
  const h = hover ? { s: live[hover.s], p: live[hover.s].points[hover.p] } : null

  return (
    <figure className="mchart">
      <figcaption className="mchart__head">
        <span className="mchart__title">{title}</span>
        {live.length > 1 && (
          <ul className="legend" aria-label="Leyenda">
            {live.map((s) => (
              <li key={s.id}>
                <span className="legend__swatch" style={{ background: s.color }} aria-hidden />
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </figcaption>
      <div className="mchart__plot">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby={`${id}-d`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Escape') return setHover(null)
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
            const order = [...flat].sort((a, b) => a.x - b.x)
            const k = hover ? order.findIndex((f) => f.si === hover.s && f.pi === hover.p) : -1
            const n = e.key === 'ArrowRight' ? Math.min(order.length - 1, k + 1) : k <= 0 ? (k === -1 ? order.length - 1 : 0) : k - 1
            setHover({ s: order[n].si, p: order[n].pi })
          }}
          onBlur={() => setHover(null)}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const px = ((e.clientX - r.left) / r.width) * W
            const py = ((e.clientY - r.top) / r.height) * H
            let best = flat[0]
            for (const f of flat) if (Math.hypot(f.x - px, (f.y - py) * 0.6) < Math.hypot(best.x - px, (best.y - py) * 0.6)) best = f
            setHover({ s: best.si, p: best.pi })
          }}
        >
          <desc id={`${id}-d`}>
            {title}.{' '}
            {live
              .map((s) => `${s.name}: de ${fmtKg(s.points[0].ref.weight)} ${unit} a ${fmtKg(s.points.at(-1)!.ref.weight)} ${unit} en ${s.points.length} entrenos`)
              .join('; ')}
            .
          </desc>
          {ticks(yMin, yMax).map((v) => (
            <g key={v}>
              <line className="chart__grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
              <text className="chart__axis" x={PAD.l - 8} y={y(v) + 4} textAnchor="end">
                {fmtKg(v)}
              </text>
            </g>
          ))}
          <text className="chart__axis" x={PAD.l} y={H - 8}>
            {shortDate(t0)}
          </text>
          {t1 !== t0 && (
            <text className="chart__axis" x={W - PAD.r} y={H - 8} textAnchor="end">
              {shortDate(t1)}
            </text>
          )}
          {monthStarts(t0, t1)
            .filter((t) => x(t) - x(t0) > 50 && x(t1) - x(t) > 50)
            .map((t) => (
              <g key={t}>
                <line className="chart__grid" x1={x(t)} x2={x(t)} y1={H - PAD.b} y2={H - PAD.b + 4} />
                <text className="chart__axis" x={x(t)} y={H - 8} textAnchor="middle">
                  {new Date(t).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}
                </text>
              </g>
            ))}
          <text className="chart__axis" x={PAD.l - 8} y={PAD.t - 16} textAnchor="end">
            {unit}
          </text>
          {h && <line className="chart__cross" x1={x(h.p.date)} x2={x(h.p.date)} y1={PAD.t} y2={H - PAD.b} />}
          {live.map((s, si) => (
            <g key={s.id}>
              <path
                className="mchart__line"
                style={{ stroke: s.color }}
                d={s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.ref.weight).toFixed(1)}`).join('')}
              />
              {s.points.map((p, pi) => (
                <circle
                  key={p.date}
                  className="mchart__dot"
                  style={{ fill: s.color }}
                  cx={x(p.date)}
                  cy={y(p.ref.weight)}
                  r={hover && hover.s === si && hover.p === pi ? 6.5 : 4.5}
                />
              ))}
              <text className="mchart__end" x={x(s.points.at(-1)!.date) + 10} y={endY.get(si)! + 4} style={{ fill: 'var(--ink)' }}>
                {s.name}
              </text>
            </g>
          ))}
        </svg>
        {h && (
          <div className="chart__tip" style={{ left: `${(x(h.p.date) / W) * 100}%` }} role="status">
            <strong>
              <span className="legend__swatch" style={{ background: h.s.color }} aria-hidden /> {h.s.name}, {longDate(h.p.date)}
            </strong>
            {h.p.sets.map((st, i) => (
              <span key={i} className={st === h.p.ref ? 'ref' : undefined}>
                {setText(st, i)}
              </span>
            ))}
          </div>
        )}
      </div>
    </figure>
  )
}
