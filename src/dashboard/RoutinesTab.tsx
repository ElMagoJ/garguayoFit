import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { bundledExercises, getRoutine, mediaExists, profiles } from '../content'
import { CARDIO_LIMITS, DEFAULT_CARDIO, isCardio, type CardioField } from '../logic/cardio'
import { routineWarnings, validateContent, type Routine } from '../logic/contentSchema'
import { DEFAULT_PROGRESS_AT } from '../logic/progression'
import { applyEdit, type ExerciseEdit, type RemotePlan } from '../logic/remoteContent'
import type { DashboardApi } from './api'
import { MUSCLES } from '../logic/muscles'
import { thumbOf } from './catalogUtils'
import { ExercisePicker } from './ExercisePicker'
import { isCardioId } from './family'
import { addDay, asPlanFor, move, muscleSets, newRow, routineMuscleSets, swapExercise, updateDay, updateExercise } from './logic'
import { MuscleTags } from './Muscles'
import { NewExercise } from './NewExercise'

const without = (d: Record<string, Routine>, k: string) => Object.fromEntries(Object.entries(d).filter(([id]) => id !== k))
/** Lo que se edita en una fila de cardio, en el sitio de Repes, Sube con y Peso inicial. */
const CARDIO_COLS: { field: CardioField; label: string; unit: string }[] = [
  { field: 'minutes', label: 'Minutos la primera vez', unit: 'minutos' },
  { field: 'speed', label: 'Velocidad la primera vez (km/h)', unit: 'km/h' },
  { field: 'incline', label: 'Inclinación la primera vez (%)', unit: '% inclinación' },
]
const num = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')))

export type RoutineDrafts = Record<string, Routine>

export function RoutinesTab({
  api,
  plans,
  edits,
  drafts,
  setDrafts,
  onSaved,
}: {
  api: DashboardApi
  plans: Record<string, RemotePlan>
  edits: Record<string, ExerciseEdit>
  /** Cambios sin guardar: viven en el panel, para no perderse al cambiar de pestaña. */
  drafts: RoutineDrafts
  setDrafts: Dispatch<SetStateAction<RoutineDrafts>>
  onSaved: (who: string, routine: Routine) => void
}) {
  const [who, setWho] = useState(profiles[0].id)
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [dayBy, setDayBy] = useState<Record<string, number>>({})
  const [picker, setPicker] = useState<{ ei: number | null } | null>(null)
  const [creating, setCreating] = useState(false)

  const profile = profiles.find((p) => p.id === who)!
  const saved = plans[who]?.routine
  const base = saved ?? asPlanFor(getRoutine(profile.routine)!, who, profile.name)
  const routine = drafts[who] ?? base
  const dirty = !!drafts[who]
  const dayIdx = Math.min(dayBy[who] ?? 0, routine.days.length - 1)
  const day = routine.days[dayIdx]
  const setDay = (i: number) => setDayBy((d) => ({ ...d, [who]: i }))
  const catalog = useMemo(() => bundledExercises.exercises.map((e) => applyEdit(e, edits[e.id])), [edits])
  const musclesOf = (id: string) => catalog.find((e) => e.id === id)?.muscles
  const setRoutine = (r: Routine) => {
    setDrafts((d) => ({ ...d, [who]: r }))
    setStatus(null)
  }

  const errors = useMemo(
    () => validateContent({ exercises: catalog }, { profiles: [{ id: who, name: who, routine: routine.id }], routines: [routine] }, mediaExists),
    [catalog, routine, who],
  )

  /** Los avisos de validación hablan de ids; aquí, con los nombres que se ven en pantalla. */
  const plain = (e: string) => e.replace(/^Rutina "[^"]*"[,:] /, '').replace(/ \("\w+"\)/, '').replace(/"([^"]+)"/, (m, id: string) => (catalog.find((x) => x.id === id) ? `«${catalog.find((x) => x.id === id)!.name}»` : m))

  const warnings = useMemo(() => routineWarnings(routine, (id) => catalog.find((e) => e.id === id)?.name ?? id, isCardioId), [catalog, routine])

  const save = async () => {
    if (errors.length) return setStatus({ kind: 'error', text: 'Corrige lo marcado antes de guardar.' })
    setSaving(true)
    try {
      await api.savePlan(who, routine)
      onSaved(who, routine)
      // Lo que se haya cambiado mientras se guardaba sigue pendiente.
      setDrafts((d) => (d[who] === routine ? without(d, who) : d))
      setStatus({ kind: 'ok', text: `Guardado. ${profile.name} lo verá la próxima vez que abra la app con conexión.` })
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
          <button key={p.id} type="button" className={`seg__btn ${who === p.id ? 'seg__btn--on' : ''}`} aria-pressed={who === p.id} onClick={() => (setWho(p.id), setStatus(null))}>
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
              <button type="button" className="btn btn--ghost" onClick={() => (setDrafts((d) => without(d, who)), setStatus(null))}>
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
              <li key={e}>{plain(e)}</li>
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

      <div className="rt">
        <div className="rt__main">
          <nav className="daytabs" aria-label="Días de la rutina">
            {routine.days.map((d, i) => (
              <button key={d.id} type="button" className={`daytab${i === dayIdx ? ' daytab--on' : ''}`} aria-pressed={i === dayIdx} onClick={() => setDay(i)}>
                <span className="daytab__n">{i + 1}</span>
                {d.name || 'Sin nombre'}
                <span className="daytab__c">{d.exercises.length}</span>
              </button>
            ))}
            <button
              type="button"
              className="daytab daytab--add"
              onClick={() => {
                const name = prompt('Nombre del día nuevo (p. ej. "Pierna"):')?.trim().slice(0, 60)
                if (!name) return
                const first = catalog.find((e) => !e.sample && !isCardio(e)) ?? catalog[0]
                setRoutine(addDay(routine, name, first.id))
                setDay(routine.days.length)
              }}
            >
              + Día
            </button>
          </nav>

          {day && (
            <section className="day">
              <header className="day__head">
                <input className="day__name" aria-label="Nombre del día" maxLength={60} value={day.name} onChange={(e) => setRoutine(updateDay(routine, dayIdx, { name: e.target.value }))} />
                <div className="icon-row">
                  <button type="button" className="icon" aria-label="Mover día antes" title="Mover antes" disabled={dayIdx === 0} onClick={() => (setRoutine({ ...routine, days: move(routine.days, dayIdx, dayIdx - 1) }), setDay(dayIdx - 1))}>
                    ←
                  </button>
                  <button
                    type="button"
                    className="icon"
                    aria-label="Mover día después"
                    title="Mover después"
                    disabled={dayIdx === routine.days.length - 1}
                    onClick={() => (setRoutine({ ...routine, days: move(routine.days, dayIdx, dayIdx + 1) }), setDay(dayIdx + 1))}
                  >
                    →
                  </button>
                  <button
                    type="button"
                    className="icon icon--danger"
                    aria-label={`Borrar el día ${day.name}`}
                    title="Borrar el día"
                    disabled={routine.days.length === 1}
                    onClick={() => {
                      if (!confirm(`¿Borrar el día "${day.name}"?`)) return
                      setRoutine({ ...routine, days: routine.days.filter((_, i) => i !== dayIdx) })
                      setDay(Math.max(0, dayIdx - 1))
                    }}
                  >
                    ✕
                  </button>
                </div>
              </header>
              <DayMuscles sets={muscleSets(day.exercises, musclesOf)} />

              <div className="exhead" aria-hidden="true">
                <span />
                <span>Ejercicio</span>
                <span>Series</span>
                <span>Repes</span>
                <span title="Si en la 2.ª serie llega a estas repes, la próxima vez sube de peso">Sube con</span>
                <span title="Peso para la primera vez (si no, empieza en 0)">Peso inicial</span>
                <span />
              </div>
              <ol className="rexlist">
                {day.exercises.map((re, ei) => {
                  const ex = catalog.find((c) => c.id === re.exercise)
                  const cardio = isCardioId(re.exercise)
                  const img = ex ? thumbOf(ex) : null
                  return (
                    <li key={`${re.exercise}-${ei}`} className="exrow">
                      <div className="exrow__order">
                        <button type="button" className="icon icon--sm" aria-label="Subir ejercicio" disabled={ei === 0} onClick={() => setRoutine(updateDay(routine, dayIdx, { exercises: move(day.exercises, ei, ei - 1) }))}>
                          ↑
                        </button>
                        <button
                          type="button"
                          className="icon icon--sm"
                          aria-label="Bajar ejercicio"
                          disabled={ei === day.exercises.length - 1}
                          onClick={() => setRoutine(updateDay(routine, dayIdx, { exercises: move(day.exercises, ei, ei + 1) }))}
                        >
                          ↓
                        </button>
                      </div>
                      <button type="button" className="exrow__pick" onClick={() => setPicker({ ei })} title="Cambiar ejercicio">
                        {img ? <img src={img} alt="" className="exrow__img" /> : <span className="exrow__img exrow__img--none" />}
                        <span className="exrow__txt">
                          <span className="exrow__name">{ex?.name ?? `Falta en el catálogo: ${re.exercise}`}</span>
                          <MuscleTags ids={ex?.muscles} max={3} cardio={cardio} />
                        </span>
                      </button>
                      {cardio ? (
                        <>
                          <label className="exrow__c">
                            <NumIn label="Tramos" value={re.sets} min={1} max={10} onChange={(v) => setRoutine(updateExercise(routine, dayIdx, ei, { sets: v }))} />
                            <span>{re.sets === 1 ? 'tramo' : 'tramos'}</span>
                          </label>
                          {CARDIO_COLS.map(({ field, label, unit }) => (
                            <label key={field} className="exrow__c">
                              <NumIn
                                label={label}
                                value={{ ...DEFAULT_CARDIO, ...re.cardio }[field]}
                                {...CARDIO_LIMITS[field]}
                                onChange={(v) => setRoutine(updateExercise(routine, dayIdx, ei, { cardio: { ...DEFAULT_CARDIO, ...re.cardio, [field]: v } }))}
                              />
                              <span>{unit}</span>
                            </label>
                          ))}
                        </>
                      ) : (
                        <>
                          <NumIn label="Series" value={re.sets} min={1} max={10} onChange={(v) => setRoutine(updateExercise(routine, dayIdx, ei, { sets: v }))} />
                          <span className="exrow__reps">
                            <NumIn label="Repes mínimas" value={re.reps[0]} min={1} onChange={(v) => setRoutine(updateExercise(routine, dayIdx, ei, { reps: [v, re.reps[1]] }))} />
                            <span className="muted">–</span>
                            <NumIn label="Repes máximas" value={re.reps[1]} min={1} onChange={(v) => setRoutine(updateExercise(routine, dayIdx, ei, { reps: [re.reps[0], v] }))} />
                          </span>
                          <NumIn label="Sube con (repes en la 2.ª serie)" value={re.progressAt} placeholder={String(DEFAULT_PROGRESS_AT)} min={1} onChange={(v) => setRoutine(updateExercise(routine, dayIdx, ei, { progressAt: v }))} />
                          <NumIn label="Peso inicial (kg)" value={re.startWeight} placeholder="—" min={0} step={0.5} onChange={(v) => setRoutine(updateExercise(routine, dayIdx, ei, { startWeight: v }))} />
                        </>
                      )}
                      <button
                        type="button"
                        className="icon icon--danger"
                        aria-label="Quitar ejercicio"
                        title="Quitar del día"
                        disabled={day.exercises.length === 1}
                        onClick={() => setRoutine(updateDay(routine, dayIdx, { exercises: day.exercises.filter((_, i) => i !== ei) }))}
                      >
                        ✕
                      </button>
                    </li>
                  )
                })}
              </ol>
              <button type="button" className="btn btn--add" onClick={() => setPicker({ ei: null })}>
                + Añadir ejercicio a {day.name || 'este día'}
              </button>
            </section>
          )}
          <p className="muted small">
            Los días se hacen en orden y en bucle (1 → 2 → 3 → 1…), sin depender del día de la semana. ¿Falta un ejercicio? Créalo desde «+ Añadir ejercicio» o en la pestaña Catálogo.
          </p>
        </div>

        <aside className="panel rt__side">
          <h3>Series por músculo</h3>
          <p className="muted small">En una vuelta completa a la rutina. Un ejercicio cuenta en todos los músculos que tiene marcados.</p>
          <MuscleBars sets={routineMuscleSets(routine, musclesOf)} />
        </aside>
      </div>

      {picker && day && (
        <ExercisePicker
          catalog={catalog}
          taken={day.exercises.map((x) => x.exercise)}
          current={picker.ei === null ? undefined : day.exercises[picker.ei].exercise}
          title={picker.ei === null ? `Añadir a ${day.name}` : 'Cambiar ejercicio'}
          onClose={() => setPicker(null)}
          onCreate={() => {
            setPicker(null)
            setCreating(true)
          }}
          onPick={(id) => {
            if (picker.ei === null) setRoutine(updateDay(routine, dayIdx, { exercises: [...day.exercises, newRow(id, isCardioId(id))] }))
            else setRoutine(swapExercise(routine, dayIdx, picker.ei, id, isCardioId))
            setPicker(null)
          }}
        />
      )}
      {creating && <NewExercise demo={api.mode === 'demo'} onClose={() => setCreating(false)} />}
    </div>
  )
}

/** Campo numérico compacto; vacío = sin valor (NaN para obligatorios, undefined para opcionales lo decide quien llama). */
function NumIn({ label, value, onChange, min, max, step, placeholder }: { label: string; value: number | undefined; onChange: (v: number) => void; min?: number; max?: number; step?: number; placeholder?: string }) {
  return (
    <input
      className="numin"
      type="number"
      aria-label={label}
      title={label}
      min={min}
      max={max}
      step={step}
      placeholder={placeholder}
      value={value === undefined || Number.isNaN(value) ? '' : value}
      onChange={(e) => onChange(num(e.target.value))}
    />
  )
}

function DayMuscles({ sets }: { sets: Map<string, number> }) {
  const list = MUSCLES.filter((m) => sets.get(m.id))
  if (!list.length) return null
  return (
    <p className="daymus">
      {list.map((m) => (
        <span key={m.id} className="daymus__i">
          {m.label} <strong>{sets.get(m.id)}</strong>
        </span>
      ))}
    </p>
  )
}

function MuscleBars({ sets }: { sets: Map<string, number> }) {
  const max = Math.max(1, ...sets.values())
  return (
    <ul className="mbars">
      {MUSCLES.map((m) => {
        const n = sets.get(m.id) ?? 0
        return (
          <li key={m.id} className={n ? '' : 'mbars--zero'}>
            <span className="mbars__l">{m.label}</span>
            <span className="mbars__track">
              <span className="mbars__fill" style={{ width: `${(n / max) * 100}%` }} />
            </span>
            <span className="mbars__n">{n}</span>
          </li>
        )
      })}
    </ul>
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
