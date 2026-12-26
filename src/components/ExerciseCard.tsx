import { History, Play, Plus, TrendingUp } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { mediaUrl } from '../content'
import { addExtraSet, db, lastDoneSets, planFor, removeExtraSet, updateSet } from '../db/repo'
import { cardioOf, DEFAULT_CARDIO, isCardio } from '../logic/cardio'
import { shortAgo } from '../logic/dates'
import { DEFAULT_PROGRESS_AT } from '../logic/progression'
import type { SessionRow, SetRow } from '../db/schema'
import type { Exercise, RoutineExercise } from '../logic/contentSchema'
import { fmtKg } from '../logic/format'
import { ConfirmSheet } from './ConfirmSheet'
import { SetBlock } from './SetBlock'

interface Props {
  session: SessionRow
  exercise: Exercise
  routineEx: RoutineExercise
  sets: SetRow[]
  onShowMedia: () => void
  onShowHistory: () => void
}

export function ExerciseCard({ session, exercise, routineEx, sets, onShowMedia, onShowHistory }: Props) {
  const cardio = isCardio(exercise)
  const firstPending = sets.findIndex((s) => !s.done)
  const doneCount = sets.length - sets.filter((s) => !s.done).length
  // Serie abierta a mano; en cuanto cambia lo marcado, vuelve a abrirse la primera pendiente.
  const [manual, setManual] = useState<{ doneCount: number; index: number } | null>(null)
  const open = manual && manual.doneCount === doneCount ? manual.index : firstPending
  const setOpen = (index: number, atDoneCount = doneCount) => setManual({ doneCount: atDoneCount, index })
  const plan = useLiveQuery(() => planFor(session, exercise.id), [session.id, exercise.id])
  // La última vez que se hizo este ejercicio, para tenerla a la vista junto a la serie en curso.
  const previous = useLiveQuery(() => lastDoneSets(session.profileId, exercise.id, session.id), [session.id, session.profileId, exercise.id])
  const previousWhen = previous?.length ? shortAgo(Math.max(...previous.map((p) => p.doneAt ?? 0))) : null
  // Sin foto de la máquina, la animación del ejercicio ocupa su sitio (mejor que una caja vacía).
  const photo = mediaUrl(exercise.photo)
  const gif = !photo && exercise.media.type === 'gif' ? mediaUrl(exercise.media.src) : null
  const video = !photo && exercise.media.type === 'video' ? mediaUrl(exercise.media.src) : null
  /** Último peso copiado a las series siguientes, para distinguirlo de uno puesto a mano. */
  const copied = useRef<number | null>(null)
  // Serie que se quiere marcar con 0 kg en una máquina con peso: se pregunta antes.
  const [zeroCheck, setZeroCheck] = useState<SetRow | null>(null)

  // Si a una fila de cardio le falta algún dato, se guarda entera: con uno solo no valdría.
  const missing = (s: SetRow) => (cardio && !cardioOf(s) ? DEFAULT_CARDIO : {})

  // Se vuelve a leer la serie: si se toca «Hecha» con el teclado abierto, lo que se acaba de escribir
  // ya está guardado, pero esta tarjeta aún enseña lo de antes.
  const onDone = async (shown: SetRow) => {
    const s = (await db.sets.get(shown.id!)) ?? shown
    if (!cardio && exercise.weightIncrement > 0 && s.weight === 0) setZeroCheck(s)
    else markDone(s)
  }

  const markDone = (s: SetRow) => {
    navigator.vibrate?.(30)
    // El peso que se cambia en una serie se copia a las siguientes que aún no se han tocado.
    // En cardio no: cada tramo suele ser distinto (p. ej. suave y luego más rápido).
    // Si no se ha cambiado, cada serie conserva su propuesta (pueden llevar pesos distintos), y las que
    // se hayan puesto a mano tampoco se tocan.
    const proposal = (x: SetRow) => plan?.sets[x.setIndex]?.weight
    const changed = s.weight !== proposal(s) || (copied.current !== null && s.weight !== copied.current)
    if (!cardio && changed) {
      const before = sets.filter((x) => x.setIndex < s.setIndex).map((x) => x.weight)
      for (const later of sets.filter((x) => x.setIndex > s.setIndex && !x.done))
        if (later.weight === proposal(later) || later.weight === copied.current || before.includes(later.weight)) updateSet(later.id!, { weight: s.weight })
      copied.current = s.weight
    }
    updateSet(s.id!, { ...missing(s), done: true })
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const facts = [
    exercise.accessory && { k: 'Accesorio', v: exercise.accessory },
    exercise.pulleyHeight && { k: 'Altura de la polea', v: exercise.pulleyHeight },
  ].filter(Boolean) as { k: string; v: string }[]

  return (
    <article className="excard card">
      <div className="excard__photo">
        {photo ? (
          <img src={photo} alt={`Máquina: ${exercise.name}`} />
        ) : gif ? (
          <img src={gif} alt={`Cómo se hace: ${exercise.name}`} />
        ) : video ? (
          <video src={video} muted loop autoPlay={!still} controls={still} playsInline aria-label={`Cómo se hace: ${exercise.name}`} />
        ) : (
          <div className="excard__nophoto">Sin foto todavía</div>
        )}
      </div>

      <div className="excard__body">
        <h2 className="excard__name">{exercise.name}</h2>

        {facts.length > 0 && (
          <dl className="excard__facts">
            {facts.map((f) => (
              <div key={f.k} className="fact">
                <dt>{f.k}</dt>
                <dd>{f.v}</dd>
              </div>
            ))}
          </dl>
        )}

        {/* Solo si la tarjeta enseña la foto de la máquina: si ya enseña la animación o el vídeo, el botón repetiría lo mismo. */}
        {photo && (
          <button type="button" className="btn btn--quiet btn--block" onClick={onShowMedia}>
            <Play size={28} strokeWidth={2.5} aria-hidden />
            Ver cómo se hace
          </button>
        )}

        {plan?.increaseTo != null && (
          <div className="notice notice--up" role="status">
            <TrendingUp size={30} strokeWidth={2.5} aria-hidden />
            <p>
              <strong className="notice__big">Hoy sube a {fmtKg(plan.increaseTo)} kg</strong>
              La última vez llegaste a {plan.referenceReps} repes. Hoy empieza con {routineEx.reps[0]} repes.
            </p>
          </div>
        )}

        <div className="excard__sets">
          {sets.map((s, i) => (
            <SetBlock
              key={s.id}
              set={s}
              n={i + 1}
              total={sets.length}
              expanded={i === open}
              cardio={cardio}
              weightStep={exercise.weightIncrement}
              repRange={routineEx.reps}
              progressAt={routineEx.progressAt ?? DEFAULT_PROGRESS_AT}
              previous={previous?.find((p) => p.setIndex === s.setIndex) ?? null}
              previousWhen={previousWhen}
              target={plan && !plan.firstTime ? (plan.sets[s.setIndex] ?? null) : null}
              afterBreak={plan?.afterBreak}
              onRemove={s.extra && !s.done ? () => removeExtraSet(s.id!) : undefined}
              onExpand={() => setOpen(i)}
              onChange={(patch) => updateSet(s.id!, { ...missing(s), ...patch })}
              onDone={() => void onDone(s)}
              onUndo={() => {
                updateSet(s.id!, { done: false })
                setOpen(i, doneCount - 1)
              }}
            />
          ))}
        </div>

        {/* Con todas hechas, por si les apetece una más. */}
        {sets.length > 0 && sets.every((s) => s.done) && sets.length < 10 && (
          <button type="button" className="btn btn--quiet btn--block" onClick={() => addExtraSet(session.id!, exercise.id)}>
            <Plus size={28} strokeWidth={2.5} aria-hidden />
            {cardio ? 'Añadir otro tramo' : 'Hacer otra serie'}
          </button>
        )}

        <button type="button" className="link-btn excard__history" onClick={onShowHistory}>
          <History size={24} aria-hidden />
          Ver lo que hice otros días
        </button>
      </div>

      <ConfirmSheet
        open={zeroCheck !== null}
        title="El peso está en 0 kg"
        body="Si has puesto peso en la máquina, apúntalo con el botón +. Así la próxima vez saldrá bien."
        confirmLabel="Sí, lo hice sin peso"
        cancelLabel="Poner el peso"
        safeFirst
        onCancel={() => setZeroCheck(null)}
        onConfirm={() => {
          if (zeroCheck) markDone(zeroCheck)
          setZeroCheck(null)
        }}
      />
    </article>
  )
}
