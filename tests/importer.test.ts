import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import jpeg from 'jpeg-js'
import { beforeEach, describe, expect, it } from 'vitest'
import { addExercise, DATASET_URL, guessAccessory, IMAGE_BASE, search, toSlug, type SourceExercise } from '../scripts/lib/importer'

const dataset: SourceExercise[] = [
  { id: 'Triceps_Pushdown_-_Rope_Attachment', name: 'Triceps Pushdown - Rope Attachment', equipment: 'cable', images: ['T/0.jpg', 'T/1.jpg'] },
  { id: 'Triceps_Pushdown', name: 'Triceps Pushdown', equipment: 'cable', images: ['P/0.jpg', 'P/1.jpg'] },
  { id: 'Leg_Press', name: 'Leg Press', equipment: 'machine', images: ['L/0.jpg', 'L/1.jpg'] },
]

const frame = (shade: number) => {
  const w = 16
  const h = 12
  const data = Buffer.alloc(w * h * 4, shade)
  return new Uint8Array(jpeg.encode({ data, width: w, height: h }, 80).data)
}

const fakeFetch = (async (url: string | URL) => {
  const u = String(url)
  if (u === DATASET_URL) return new Response(JSON.stringify(dataset))
  if (u.startsWith(IMAGE_BASE)) return new Response(frame(u.endsWith('0.jpg') ? 40 : 200))
  return new Response('nope', { status: 404 })
}) as typeof fetch

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'garguayofit-'))
  mkdirSync(join(dir, 'media'))
  writeFileSync(join(dir, 'exercises.json'), JSON.stringify({ exercises: [] }))
})
const deps = () => ({ fetch: fakeFetch, contentDir: dir, log: () => {} })

describe('importador de ejercicios', () => {
  it('busca por id exacto, por nombre exacto y por palabras', () => {
    expect(search(dataset, 'Leg_Press').map((e) => e.id)).toEqual(['Leg_Press'])
    expect(search(dataset, 'triceps pushdown').map((e) => e.id)).toEqual(['Triceps_Pushdown'])
    expect(search(dataset, 'rope pushdown').map((e) => e.id)).toEqual(['Triceps_Pushdown_-_Rope_Attachment'])
    expect(search(dataset, 'pushdown')).toHaveLength(2)
    expect(search(dataset, 'sentadilla búlgara')).toEqual([])
  })

  it('genera ids limpios y deduce el accesorio', () => {
    expect(toSlug('Triceps Pushdown - Rope Attachment')).toBe('triceps-pushdown-rope-attachment')
    expect(guessAccessory('Triceps Pushdown - Rope Attachment')).toBe('Cuerda')
    expect(guessAccessory('Leg Press')).toBeNull()
  })

  it('descarga los fotogramas, crea un GIF animado y lo añade a exercises.json', async () => {
    const r = await addExercise('rope pushdown', { name: 'Polea alta con cuerda', increment: 5 }, deps())
    expect(r.kind).toBe('added')
    if (r.kind !== 'added') return
    const gif = readFileSync(join(dir, r.gifPath))
    expect(gif.subarray(0, 6).toString('ascii')).toBe('GIF89a')
    // Dos fotogramas = dos bloques de descriptor de imagen (0x2C) tras extensiones de control (0x21 0xF9).
    expect(gif.toString('latin1').split('\x21\xF9').length - 1).toBe(2)

    const saved = JSON.parse(readFileSync(join(dir, 'exercises.json'), 'utf8')).exercises
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({
      id: 'triceps-pushdown-rope-attachment',
      name: 'Polea alta con cuerda',
      accessory: 'Cuerda',
      weightIncrement: 5,
      media: { type: 'gif', src: 'media/gifs/triceps-pushdown-rope-attachment.gif' },
      source: { db: 'free-exercise-db', id: 'Triceps_Pushdown_-_Rope_Attachment' },
    })
  })

  it('sin nombre en español deja un nombre para traducir', async () => {
    const r = await addExercise('Leg_Press', {}, deps())
    expect(r.kind === 'added' && r.exercise.name).toBe('[Traducir] Leg Press')
  })

  it('con varias coincidencias no toca nada y devuelve candidatos', async () => {
    const r = await addExercise('pushdown', {}, deps())
    expect(r.kind).toBe('many')
    expect(JSON.parse(readFileSync(join(dir, 'exercises.json'), 'utf8')).exercises).toEqual([])
  })

  it('no duplica un id que ya existe', async () => {
    await addExercise('Leg_Press', {}, deps())
    const r = await addExercise('Leg_Press', {}, deps())
    expect(r).toEqual({ kind: 'exists', id: 'leg-press' })
    expect(existsSync(join(dir, 'media', 'gifs', 'leg-press.gif'))).toBe(true)
  })

  it('sin resultados devuelve "none"', async () => {
    expect((await addExercise('zzz', {}, deps())).kind).toBe('none')
  })
})
