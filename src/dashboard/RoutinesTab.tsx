import { useMemo, useState } from 'react'
import { allExercises, bundledExercises, getRoutine, mediaExists, profiles } from '../content'
import { routineWarnings, validateContent, type Routine } from '../logic/contentSchema'
import { DEFAULT_PROGRESS_AT } from '../logic/progression'
import { applyEdit, type ExerciseEdit, type RemotePlan } from '../logic/remoteContent'
import type { DashboardApi } from './api'
import { addDay, asPlanFor, move, updateDay, updateExercise } from './logic'

const without = (d: Record<string, Routine>, k: string) => Object.fromEntries(Object.entries(d).filter(([id]) => id !== k))
const num = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')))

export function RoutinesTab({ api, plans, edits, onSaved }: { api: DashboardApi; plans: Record<string, RemotePlan>; edits: Record<string, ExerciseEdit>; onSaved: () => void }) {
  const [who, setWho] = useState(profiles[0].id)
  const [drafts, setDrafts] = useState<Record<string, Routine>>({})
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const profile = profiles.find((p) => p.id === who)!
  const saved = plans[who]?.routine
  const base = saved ?? asPlanFor(getRoutine(profile.routine)!, who, profile.name)
  const routine = drafts[who] ?? base
  const dirty = !!drafts[who]
  const catalog = useMemo(() => bundledExercises.exercises.map((e) => applyEdit(e, edits[e.id])), [edits])
  const setRoutine = (r: Routine) => {
    setDrafts((d) => ({ ...d, [who]: r }))
    setStatus(null)
  }

  const errors = useMemo(
    () => validateContent({ exercises: catalog }, { profiles: [{ id: who, name: who, routine: routine.id }], routines: [routine] }, mediaExists),
    [catalog, routine, who],
  )

  const warnings = useMemo(() => routineWarnings(routine, (id) => catalog.find((e) => e.id === id)?.name ?? id), [catalog, routine])

  const save = async () => {
    if (errors.length) return setStatus({ kind: 'error', text: 'Corrige lo marcado antes de guardar.' })
    setSaving(true)
    try {
      await api.savePlan(who, routine)
      setDrafts((d) => without(d, who))
      setStatus({ kind: 'ok', text: `Guardado. ${profile.name} lo verá la próxima vez que abra la app con conexión.` })
      onSaved()
    } catch (e) {
      setStatus({ kind: 'error', text: `No se pudo guardar: ${(e as Error).message}` })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack">
      <nav className="seg" aria-label="Persona">
        {profiles.map((p) => (
          <button key={p.id} type="button" className={`seg__btn ${who === p.id ? 'seg__btn--on' : ''}`} aria-pressed={who === p.id} onClick={() => setWho(p.id)}>
            {p.name}
            {drafts[p.id] && <span className="dot" title="Cambios sin guardar" />}
          </button>
        ))}
      </nav>

      <section className="panel">
        <header className="panel__head panel__head--row">
          <div>
            <label className="field field--inline">
              <span>Nombre de la rutina</span>
              <input value={routine.name} onChange={(e) => setRoutine({ ...routine, name: e.target.value })} />
            </label>
            <p className="muted small">
              {saved
                ? `Rutina propia de ${profile.name}, guardada el ${new Date(plans[who].updatedAt).toLocaleString('es-ES')}.`
                : `${profile.name} usa la rutina que viene dentro de la app. Al guardar, pasa a usar esta.`}
            </p>
          </div>
          <div className="actions">
            <CopyTo current={who} onCopy={(to) => setDrafts((d) => ({ ...d, [to]: asPlanFor(routine, to, profiles.find((p) => p.id === to)!.name) }))} />
            {dirty && (
              <button type="button" className="btn btn--ghost" onClick={() => setDrafts((d) => without(d, who))}>
                Descartar cambios
              </button>
            )}
            <button type="button" className="btn btn--primary" disabled={!dirty || saving} onClick={save}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </header>
        {status && (
          <p className={`banner banner--${status.kind}`} role="status">
            {status.text}
          </p>
        )}
        {errors.length > 0 && (
          <ul className="banner banner--error">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {warnings.length > 0 && (
          <ul className="banner banner--warn">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="days">
        {routine.days.map((day, di) => (
          <section key={day.id} className="day">
            <header className="day__head">
              <span className="day__n">{di + 1}</span>
              <input className="day__name" aria-label="Nombre del día" value={day.name} onChange={(e) => setRoutine(updateDay(routine, di, { name: e.target.value }))} />
              <div className="icon-row">
                <button type="button" className="icon" aria-label="Mover día antes" disabled={di === 0} onClick={() => setRoutine({ ...routine, days: move(routine.days, di, di - 1) })}>
                  ←
                </button>
                <button type="button" className="icon" aria-label="Mover día después" disabled={di === routine.days.length - 1} onClick={() => setRoutine({ ...routine, days: move(routine.days, di, di + 1) })}>
                  →
                </button>
                <button
                  type="button"
                  className="icon icon--danger"
                  aria-label={`Borrar el día ${day.name}`}
                  disabled={routine.days.length === 1}
                  onClick={() => confirm(`¿Borrar el día "${day.name}"?`) && setRoutine({ ...routine, days: routine.days.filter((_, i) => i !== di) })}
                >
                  ✕
                </button>
              </div>
            </header>

            <ol className="exlist">
              {day.exercises.map((re, ei) => (
                <li key={`${re.exercise}-${ei}`} className="exrow">
                  <select aria-label="Ejercicio" value={re.exercise} onChange={(e) => setRoutine(updateExercise(routine, di, ei, { exercise: e.target.value }))}>
                    {catalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <div className="exrow__nums">
                    <label className="field">
                      <span>Series</span>
                      <input type="number" min={1} max={10} value={re.sets} onChange={(e) => setRoutine(updateExercise(routine, di, ei, { sets: num(e.target.value) }))} />
                    </label>
                    <label className="field">
                      <span>Repes mín.</span>
                      <input type="number" min={1} value={re.reps[0]} onChange={(e) => setRoutine(updateExercise(routine, di, ei, { reps: [num(e.target.value), re.reps[1]] }))} />
                    </label>
                    <label className="field">
                      <span>Repes máx.</span>
                      <input type="number" min={1} value={re.reps[1]} onChange={(e) => setRoutine(updateExercise(routine, di, ei, { reps: [re.reps[0], num(e.target.value)] }))} />
                    </label>
                    <label className="field" title="Si en la 2.ª serie llega a estas repes, la próxima vez sube de peso">
                      <span>Sube con</span>
                      <input
                        type="number"
                        min={1}
                        placeholder={String(DEFAULT_PROGRESS_AT)}
                        value={re.progressAt ?? ''}
                        onChange={(e) => setRoutine(updateExercise(routine, di, ei, { progressAt: num(e.target.value) }))}
                      />
                    </label>
                    <label className="field" title="Peso para la primera vez (si no, empieza en 0 y lo ajustan)">
                      <span>Peso inicial</span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        placeholder="—"
                        value={re.startWeight ?? ''}
                        onChange={(e) => setRoutine(updateExercise(routine, di, ei, { startWeight: num(e.target.value) }))}
                      />
                    </label>
                  </div>
                  <div className="icon-row">
                    <button type="button" className="icon" aria-label="Subir ejercicio" disabled={ei === 0} onClick={() => setRoutine(updateDay(routine, di, { exercises: move(day.exercises, ei, ei - 1) }))}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className="icon"
                      aria-label="Bajar ejercicio"
                      disabled={ei === day.exercises.length - 1}
                      onClick={() => setRoutine(updateDay(routine, di, { exercises: move(day.exercises, ei, ei + 1) }))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="icon icon--danger"
                      aria-label="Quitar ejercicio"
                      disabled={day.exercises.length === 1}
                      onClick={() => setRoutine(updateDay(routine, di, { exercises: day.exercises.filter((_, i) => i !== ei) }))}
                    >
                      ✕
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => setRoutine(updateDay(routine, di, { exercises: [...day.exercises, { exercise: catalog[0].id, sets: 3, reps: [10, 12] }] }))}
            >
              + Añadir ejercicio
            </button>
          </section>
        ))}
        <button
          type="button"
          className="day day--add"
          onClick={() => {
            const name = prompt('Nombre del día nuevo (p. ej. "Pierna"):')?.trim()
            if (name) setRoutine(addDay(routine, name, allExercises()[0].id))
          }}
        >
          + Añadir día
        </button>
      </div>
      <p className="muted small">
        Los días se hacen en orden y en bucle (1 → 2 → 3 → 1…), sin depender del día de la semana. Para añadir un ejercicio que no está en la lista, hay que importarlo
        con <code>npm run add-exercise</code> y publicar la app (ver README).
      </p>
    </div>
  )
}

function CopyTo({ current, onCopy }: { current: string; onCopy: (to: string) => void }) {
  return (
    <select
      className="btn btn--ghost"
      aria-label="Copiar esta rutina a otra persona"
      value=""
      onChange={(e) => {
        const to = e.target.value
        if (to && confirm(`¿Copiar esta rutina a ${profiles.find((p) => p.id === to)!.name}? Tendrás que guardarla en su pestaña.`)) onCopy(to)
      }}
    >
      <option value="">Copiar a…</option>
      {profiles
        .filter((p) => p.id !== current)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
    </select>
  )
}
