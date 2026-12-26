import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Flag, Plus, Repeat2, Settings, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { ExerciseCard } from '../components/ExerciseCard'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { getExercise } from '../content'
import { InstallCard } from '../pwa/InstallCard'
import { addTodayExercise, db, dayOf, discardSession, dropEmptyRepeat, finishSession, removeTodayExercise, sessionExercises, swapTodayExercise, withDoneExercises } from '../db/repo'
import { useOverlay } from '../components/useOverlay'
import { ExerciseChooser } from './ExerciseChooser'
import type { SessionRow } from '../db/schema'
import { isCardio } from '../logic/cardio'
import type { Routine } from '../logic/contentSchema'

interface Props {
  routine: Routine
  session: SessionRow
  onShowMedia: (exerciseId: string) => void
  onShowHistory: (exerciseId: string) => void
  onSettings: () => void
  onFinished: () => void
  onDiscarded: () => void
}

/** "3 series", "1 tramo" o "3 series y 1 tramo" (el cardio va por tramos). */
const countText = (series: number, tramos: number) =>
  [series > 0 && `${series} ${series === 1 ? 'serie' : 'series'}`, tramos > 0 && `${tramos} ${tramos === 1 ? 'tramo' : 'tramos'}`].filter(Boolean).join(' y ')

export function Workout({ routine, session: initial, onShowMedia, onShowHistory, onSettings, onFinished, onDiscarded }: Props) {
  // La sesión se lee en vivo: si se cambia un ejercicio, su lista de hoy cambia.
  const session = useLiveQuery(() => db.sessions.get(initial.id!), [initial.id]) ?? initial
  const day = dayOf(routine, session.dayId)
  const chooser = useOverlay<{ kind: 'swap' | 'add'; index: number }>()
  const sets = useLiveQuery(() => db.sets.where('sessionId').equals(session.id!).toArray(), [session.id])
  // null = aún no ha elegido: se abre en el primer ejercicio con algo pendiente
  // (si Android cerró la app entre series, al volver sigue donde iba).
  const [index, setIndex] = useState<number | null>(null)
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd')
  const [confirm, setConfirm] = useState(false)
  const [discard, setDiscard] = useState(false)
  const top = useRef<HTMLDivElement>(null)

  if (!sets) return <div className="screen" aria-busy="true" />

  const items = withDoneExercises(sessionExercises(session, routine), sets)
    .map((re) => ({
      re,
      ex: getExercise(re.exercise),
      // Si la rutina bajó de series a mitad de entreno, la que sobra solo se ve si ya estaba hecha.
      sets: sets.filter((s) => s.exerciseId === re.exercise && (s.done || s.extra || s.setIndex < re.sets)).sort((a, b) => a.setIndex - b.setIndex),
    }))
    .filter((x) => x.ex)

  // No debería pasar (el contenido se valida), pero mejor un mensaje que una pantalla en blanco.
  if (items.length === 0)
    return (
      <div className="screen workout">
        <header className="topbar">
          <div className="topbar__title">
            <p className="topbar__name">{day.name}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onSettings} aria-label="Ajustes">
            <Settings size={30} strokeWidth={2.25} />
          </button>
        </header>
        <p className="workout__empty">Hoy no hay ejercicios en tu rutina. Avisa a quien te la prepara.</p>
      </div>
    )

  const firstPending = items.findIndex((it) => it.sets.some((s) => !s.done))
  const i = Math.min(index ?? (firstPending === -1 ? items.length - 1 : firstPending), items.length - 1)
  // Al abrir se fija ese ejercicio: al completar sus series no salta solo al siguiente
  // (así se ve "Hacer otra serie" y se pasa con Siguiente, como en el resto).
  if (index === null) setIndex(i)
  const cur = items[i]
  const dayIds = day.exercises.map((e) => e.exercise)
  const curStarted = cur.sets.some((s) => s.done)
  const curAdded = !dayIds.includes(cur.re.exercise)
  const isLast = i === items.length - 1
  const curDone = cur.sets.every((s) => s.done)
  const done = sets.filter((s) => s.done).length
  const pending = items.reduce((n, it) => n + it.sets.filter((s) => !s.done).length, 0)

  const tramosDone = sets.filter((s) => s.done && isCardio(getExercise(s.exerciseId))).length
  const tramosPending = items.reduce((n, it) => n + (isCardio(it.ex) ? it.sets.filter((s) => !s.done).length : 0), 0)
  const nothing =
    tramosPending === 0
      ? { title: 'No has marcado ninguna serie', what: 'cada serie que hagas' }
      : tramosPending === pending
        ? { title: 'No has marcado ningún tramo', what: 'cada tramo que hagas' }
        : { title: 'No has marcado nada', what: 'lo que hagas' }

  const go = (to: number) => {
    setDir(to > i ? 'fwd' : 'back')
    setIndex(to)
    top.current?.scrollIntoView({ block: 'start' })
    window.scrollTo({ top: 0 })
  }

  /** Un segundo entreno del día sin nada hecho se quita del todo (vuelve «Hecho»); si no, se vacía. */
  const dropToday = async () => {
    if (!(await dropEmptyRepeat(session))) await discardSession(session, routine)
  }

  const finish = async () => {
    await finishSession(session.id!)
    onFinished()
  }

  return (
    <div className="screen workout" ref={top} inert={chooser.overlay ? true : undefined}>
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => setDiscard(true)} aria-label="Descartar el entreno de hoy">
          <Trash2 size={28} strokeWidth={2.25} />
        </button>
        <div className="topbar__title">
          <p className="topbar__name">{day.name}</p>
          <p className="topbar__sub">
            Ejercicio {i + 1} de {items.length}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onSettings} aria-label="Ajustes">
          <Settings size={30} strokeWidth={2.25} />
        </button>
      </header>

      <ol className="progress" aria-label="Ejercicios de hoy">
        {items.map((it, k) => {
          const state = it.sets.every((s) => s.done) ? 'done' : k === i ? 'current' : 'todo'
          return (
            <li key={it.re.exercise + k} className={`progress__seg progress__seg--${state}`}>
              <button type="button" onClick={() => go(k)} aria-label={`Ir al ejercicio ${k + 1}`} aria-current={k === i ? 'step' : undefined} />
            </li>
          )
        })}
      </ol>

      <InstallCard dismissible />

      {routine.sample && <p className="sample-tag workout__sample">Rutina de ejemplo (datos de prueba)</p>}

      <div key={cur.re.exercise + i} className={`workout__slide workout__slide--${dir}`}>
        <ExerciseCard
          session={session}
          exercise={cur.ex!}
          routineEx={cur.re}
          sets={cur.sets}
          onShowMedia={() => onShowMedia(cur.re.exercise)}
          onShowHistory={() => onShowHistory(cur.re.exercise)}
        />
      </div>

      <div className="change-row">
        {!curStarted && (
          <button type="button" className="btn btn--quiet change-row__btn" onClick={() => chooser.open({ kind: 'swap', index: i })}>
            <Repeat2 size={24} strokeWidth={2.5} aria-hidden />
            Hacer otro en su lugar
          </button>
        )}
        <button type="button" className="btn btn--quiet change-row__btn" onClick={() => chooser.open({ kind: 'add', index: i })}>
          <Plus size={24} strokeWidth={2.5} aria-hidden />
          Añadir otro ejercicio
        </button>
        {curAdded && !curStarted && items.length > 1 && (
          <button
            type="button"
            className="btn btn--quiet change-row__btn"
            onClick={async () => {
              await removeTodayExercise(session, routine, i)
              go(Math.max(0, i - 1))
            }}
          >
            <X size={24} strokeWidth={2.5} aria-hidden />
            Quitar este de hoy
          </button>
        )}
      </div>

      <nav className="bottombar" aria-label="Pasar de ejercicio">
        <button type="button" className="btn btn--quiet bottombar__prev" disabled={i === 0} onClick={() => go(i - 1)}>
          <ChevronLeft size={32} strokeWidth={2.75} aria-hidden />
          Anterior
        </button>
        {isLast ? (
          <button type="button" className={`btn ${pending > 0 ? 'btn--quiet' : 'btn--done'} btn--xl bottombar__next`} onClick={() => (pending > 0 ? setConfirm(true) : finish())}>
            <Flag size={30} strokeWidth={2.5} aria-hidden />
            Terminar
          </button>
        ) : (
          <button type="button" className={`btn ${curDone ? 'btn--primary is-ready' : 'btn--quiet'} btn--xl bottombar__next`} onClick={() => go(i + 1)}>
            Siguiente
            <ChevronRight size={34} strokeWidth={2.75} aria-hidden />
          </button>
        )}
      </nav>

      {done === 0 ? (
        // Terminar sin nada marcado no cuenta como entreno: si no, al día siguiente se saltaría este día.
        <ConfirmSheet
          open={confirm}
          title={nothing.title}
          body={`Marca con el tic ${nothing.what}. Si sales ahora, no se guarda nada y la próxima vez te toca este mismo día.`}
          confirmLabel="Salir sin guardar"
          cancelLabel="Seguir entrenando"
          safeFirst
          onConfirm={async () => {
            setConfirm(false)
            await dropToday()
            onDiscarded()
          }}
          onCancel={() => setConfirm(false)}
        />
      ) : (
        <ConfirmSheet
          open={confirm}
          title={`Te ${pending === 1 ? 'queda' : 'quedan'} ${countText(pending - tramosPending, tramosPending)} sin marcar`}
          body="Si terminas ahora, se guarda lo que has marcado. Lo que no hayas hecho no cuenta para la próxima vez."
          confirmLabel="Terminar igualmente"
          cancelLabel="Seguir entrenando"
          onConfirm={() => {
            setConfirm(false)
            finish()
          }}
          onCancel={() => setConfirm(false)}
        />
      )}

      {/* Fuera del entreno (portal): así lo de detrás queda inerte. */}
      {chooser.overlay && createPortal(
        <ExerciseChooser
          title={chooser.overlay.kind === 'swap' ? `¿Qué haces en vez de «${items[chooser.overlay.index]?.ex?.name ?? ''}»?` : '¿Qué ejercicio añades?'}
          exclude={items.map((it) => it.re.exercise)}
          showSamples={!!routine.sample}
          onBack={chooser.close}
          onPick={async (id) => {
            const o = chooser.overlay!
            chooser.close()
            if (o.kind === 'swap') {
              await swapTodayExercise(session, routine, o.index, id)
              go(o.index)
            } else {
              await addTodayExercise(session, routine, o.index, id)
              go(o.index + 1)
            }
          }}
        />,
        document.body,
      )}

      <ConfirmSheet
        open={discard}
        title="¿Descartar el entreno de hoy?"
        body={done > 0 ? `Se borra lo que has apuntado hoy (${countText(done - tramosDone, tramosDone)}) y vuelves al inicio. No se puede deshacer.` : 'Vuelves al inicio sin guardar nada.'}
        confirmLabel="Descartar entreno"
        cancelLabel="Seguir entrenando"
        danger
        safeFirst
        onConfirm={async () => {
          setDiscard(false)
          await dropToday()
          onDiscarded()
        }}
        onCancel={() => setDiscard(false)}
      />
    </div>
  )
}
