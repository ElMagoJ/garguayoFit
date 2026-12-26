/** Resumen: ejercicios que hicieron en el gimnasio fuera de su rutina, para pasarlos a ella con un clic. */
import { useMemo, useState } from 'react'
import type { SessionDoc } from '../sync/types'
import { isCardioId, type Family } from './family'
import { gymChanges } from './logic'

const DAY = 86_400_000
const KEY = 'garguayofit:panel:ignoredChanges'
const loadIgnored = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}
const dayMonth = (t: number) => new Date(t).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })

export function GymChanges({
  sessions,
  family,
  now,
  onApply,
}: {
  sessions: SessionDoc[]
  family: Family
  now: number
  onApply: (profileId: string, dayId: string, add: string, replace: string | null) => Promise<void>
}) {
  const [ignored, setIgnored] = useState(loadIgnored)
  const [choice, setChoice] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const people = family.people
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? id

  const list = useMemo(
    () =>
      gymChanges(sessions, family.routineOf, (id) => Math.max(now - 30 * DAY, family.planUpdatedAt(id)))
        .filter((c) => people.some((p) => p.id === c.profileId))
        // Un ejercicio que no está en el catálogo dejaría la rutina inservible: el móvil la rechazaría entera.
        .flatMap((c) => c.added.filter((id) => family.exercise(id)).map((add) => ({ ...c, add, key: `${c.key}-${add}` })))
        .filter((c) => !ignored.includes(c.key))
        // Si lo mismo se repite en varios entrenos, se enseña solo el último.
        .filter((c, i, all) => all.findIndex((x) => x.profileId === c.profileId && x.dayId === c.dayId && x.add === c.add) === i),
    [sessions, family, now, people, ignored],
  )

  if (!list.length && !msg) return null

  const ignore = (key: string) => {
    const next = [...ignored, key]
    localStorage.setItem(KEY, JSON.stringify(next.slice(-300)))
    setIgnored(next)
  }

  return (
    <section className="panel gymch">
      <header className="panel__head">
        <h2>Cambios en el gimnasio</h2>
        <p className="muted">Ejercicios que hicieron fuera de su rutina. Si te parece bien, pásalo a su rutina; si no, ignóralo.</p>
      </header>
      {msg && (
        <p className={`banner banner--${msg.ok ? 'ok' : 'error'}`} role="status">
          {msg.text}
        </p>
      )}
      <ul className="gymch__list">
        {list.map((c) => {
          // La cinta suele ir además de lo otro: por defecto no quita un ejercicio de fuerza.
          const replace = choice[c.key] ?? (isCardioId(c.add) ? '' : (c.skipped[0] ?? ''))
          return (
            <li key={c.key} className="gymch__item">
              <div className="gymch__txt">
                <p>
                  <strong>{nameOf(c.profileId)}</strong> hizo <strong>{family.exName(c.add)}</strong> en {c.dayName}
                  <span className="muted"> · {dayMonth(c.date)}</span>
                </p>
                {c.skipped.length > 0 && <p className="muted small">Ese día no hizo: {c.skipped.map((id) => family.exName(id)).join(', ')}.</p>}
              </div>
              <div className="gymch__act">
                <select className="gymch__sel" aria-label="Cómo pasarlo a la rutina" value={replace} onChange={(e) => setChoice({ ...choice, [c.key]: e.target.value })}>
                  {c.skipped.map((id) => (
                    <option key={id} value={id}>
                      En lugar de {family.exName(id)}
                    </option>
                  ))}
                  <option value="">Añadirlo al final de {c.dayName}</option>
                </select>
                <button
                  type="button"
                  className="btn btn--primary btn--small"
                  disabled={busy !== null}
                  onClick={async () => {
                    setBusy(c.key)
                    try {
                      await onApply(c.profileId, c.dayId, c.add, replace || null)
                      setMsg({ ok: true, text: `Guardado en la rutina de ${nameOf(c.profileId)}. Le llega la próxima vez que abra la app.` })
                    } catch (e) {
                      setMsg({ ok: false, text: `No se pudo guardar: ${(e as Error).message}` })
                    } finally {
                      setBusy(null)
                    }
                  }}
                >
                  Pasar a su rutina
                </button>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => ignore(c.key)}>
                  Ignorar
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
