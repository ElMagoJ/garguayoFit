import type { Routine } from './contentSchema'

/**
 * Qué día de la rutina toca: el siguiente al último entrenado, en bucle.
 * No depende del día de la semana: si un día no van, no se salta nada.
 */
export function nextDayId(routine: Routine, lastDayId: string | null | undefined): string {
  const i = routine.days.findIndex((d) => d.id === lastDayId)
  if (i === -1) return routine.days[0].id
  return routine.days[(i + 1) % routine.days.length].id
}
