import { describe, expect, it } from 'vitest'
import { nextDayId } from '../src/logic/schedule'
import type { Routine } from '../src/logic/contentSchema'

const routine: Routine = {
  id: 'r',
  name: 'r',
  days: ['A', 'B', 'C'].map((id) => ({ id, name: id, exercises: [] })),
}

describe('nextDayId', () => {
  it('empieza por el primer día sin historial', () => expect(nextDayId(routine, null)).toBe('A'))
  it('avanza al siguiente', () => expect(nextDayId(routine, 'A')).toBe('B'))
  it('vuelve al principio tras el último', () => expect(nextDayId(routine, 'C')).toBe('A'))
  it('si el día ya no existe en la rutina, empieza por el primero', () => expect(nextDayId(routine, 'Z')).toBe('A'))
})
