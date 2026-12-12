import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Flag, Settings, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { ExerciseCard } from '../components/ExerciseCard'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { getExercise } from '../content'
import { InstallCard } from '../pwa/InstallCard'
import { db, dayOf, discardSession, finishSession } from '../db/repo'
import type { SessionRow } from '../db/schema'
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

export function Workout({ routine, session, onShowMedia, onShowHistory, onSettings, onFinished, onDiscarded }: Props) {
  const day = dayOf(routine, session.dayId)
  const sets = useLiveQuery(() => db.sets.where('sessionId').equals(session.id!).toArray(), [session.id])
  // null = aún no ha elegido: se abre en el primer ejercicio con algo pendiente
  // (si Android cerró la app entre series, al volver sigue donde iba).
  const [index, setIndex] = useState<number | null>(null)
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd')
  const [confirm, setConfirm] = useState(false)
  const [discard, setDiscard] = useState(false)
  const top = useRef<HTMLDivElement>(null)

  if (!sets) return <div className="screen" aria-busy="true" />

  const items = day.exercises
    .map((re) => ({ re, ex: getExercise(re.exercise), sets: sets.filter((s) => s.exerciseId === re.exercise).sort((a, b) => a.setIndex - b.setIndex) }))
    .filter((x) => x.ex)
  const firstPending = items.findIndex((it) => it.sets.some((s) => !s.done))
  const i = Math.min(index ?? (firstPending === -1 ? items.length - 1 : firstPending), items.length - 1)
  const cur = items[i]
  const isLast = i === items.length - 1
  const curDone = cur.sets.every((s) => s.done)
  const done = sets.filter((s) => s.done).length
  const pending = sets.filter((s) => !s.done && items.some((it) => it.re.exercise === s.exerciseId)).length

  const go = (to: number) => {
    setDir(to > i ? 'fwd' : 'back')
    setIndex(to)
    top.current?.scrollIntoView({ block: 'start' })
    window.scrollTo({ top: 0 })
  }

  const finish = async () => {
    await finishSession(session.id!)
    onFinished()
  }

  return (
    <div className="screen workout" ref={top}>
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

      <ConfirmSheet
        open={confirm}
        title={`Te ${pending === 1 ? 'queda 1 serie' : `quedan ${pending} series`} sin marcar`}
        body="Si terminas ahora, se guarda lo que has marcado."
        confirmLabel="Terminar igualmente"
        cancelLabel="Seguir entrenando"
        onConfirm={() => {
          setConfirm(false)
          finish()
        }}
        onCancel={() => setConfirm(false)}
      />

      <ConfirmSheet
        open={discard}
        title="¿Descartar el entreno de hoy?"
        body={done > 0 ? `Se borra lo que has apuntado hoy (${done === 1 ? '1 serie' : `${done} series`}) y vuelves al inicio. No se puede deshacer.` : 'Vuelves al inicio sin guardar nada.'}
        confirmLabel="Descartar entreno"
        cancelLabel="Seguir entrenando"
        danger
        safeFirst
        onConfirm={async () => {
          setDiscard(false)
          await discardSession(session, routine)
          onDiscarded()
        }}
        onCancel={() => setDiscard(false)}
      />
    </div>
  )
}
