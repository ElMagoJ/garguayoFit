/** Músculos que se pueden asignar a un ejercicio (lista cerrada, la eligió el autor). */
export const MUSCLES = [
  { id: 'pecho', label: 'Pecho', zone: 'Empuje' },
  { id: 'hombro-anterior', label: 'Hombro anterior', zone: 'Empuje' },
  { id: 'hombro-medio', label: 'Hombro medio', zone: 'Empuje' },
  { id: 'triceps', label: 'Tríceps', zone: 'Empuje' },
  { id: 'dorsales', label: 'Dorsales', zone: 'Tirón' },
  { id: 'espalda-alta', label: 'Espalda alta', zone: 'Tirón' },
  { id: 'hombro-posterior', label: 'Hombro posterior', zone: 'Tirón' },
  { id: 'biceps', label: 'Bíceps', zone: 'Tirón' },
  { id: 'antebrazo', label: 'Antebrazo', zone: 'Tirón' },
  { id: 'gluteo', label: 'Glúteo', zone: 'Pierna' },
  { id: 'cuadriceps', label: 'Cuádriceps', zone: 'Pierna' },
  { id: 'femoral', label: 'Femoral', zone: 'Pierna' },
  { id: 'aductores', label: 'Aductores', zone: 'Pierna' },
  { id: 'gemelos', label: 'Gemelos', zone: 'Pierna' },
  { id: 'lumbar', label: 'Lumbar', zone: 'Tronco' },
  { id: 'abs', label: 'Abdominales', zone: 'Tronco' },
] as const

export type MuscleId = (typeof MUSCLES)[number]['id']
export const MUSCLE_IDS: readonly string[] = MUSCLES.map((m) => m.id)
export const isMuscle = (x: unknown): x is MuscleId => typeof x === 'string' && MUSCLE_IDS.includes(x)
export const muscleLabel = (id: string) => MUSCLES.find((m) => m.id === id)?.label ?? id

/** Ordena según la lista (para que siempre salgan en el mismo orden) y quita repetidos. */
export const sortMuscles = (ids: readonly string[]): MuscleId[] => MUSCLES.map((m) => m.id).filter((id) => ids.includes(id))

/**
 * Sugerencia a partir de la base libre (free-exercise-db), que usa músculos en inglés y no
 * distingue las tres cabezas del hombro: se deducen del nombre. Es un borrador que se revisa a mano.
 */
export function musclesFromSource(primary: string[] = [], secondary: string[] = [], name = ''): MuscleId[] {
  const n = name.toLowerCase()
  const out = new Set<MuscleId>()
  for (const m of [...primary, ...secondary]) {
    switch (m.toLowerCase()) {
      case 'chest': out.add('pecho'); break
      case 'triceps': out.add('triceps'); break
      case 'biceps': out.add('biceps'); break
      case 'forearms': out.add('antebrazo'); break
      case 'lats': out.add('dorsales'); break
      case 'middle back': case 'traps': out.add('espalda-alta'); break
      case 'lower back': out.add('lumbar'); break
      case 'abdominals': out.add('abs'); break
      case 'quadriceps': out.add('cuadriceps'); break
      case 'hamstrings': out.add('femoral'); break
      case 'glutes': case 'abductors': out.add('gluteo'); break
      case 'adductors': out.add('aductores'); break
      case 'calves': out.add('gemelos'); break
      case 'shoulders':
        if (/rear|reverse|face pull/.test(n)) out.add('hombro-posterior')
        else if (/lateral|side|deltoid raise|upright/.test(n)) out.add('hombro-medio')
        else out.add('hombro-anterior')
        break
    }
  }
  return sortMuscles([...out])
}
