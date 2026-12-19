/**
 * Importador de ejercicios desde free-exercise-db (https://github.com/yuhonas/free-exercise-db),
 * dominio público (Unlicense). Ver DECISIONS.md → "Importador".
 */
import { musclesFromSource } from '../../src/logic/muscles.ts'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Exercise, ExercisesFile } from '../../src/logic/contentSchema.ts'

import { framesToGif, guessAccessory, search, toSlug, type SourceExercise } from '../../src/logic/exerciseSource.ts'

export { DATASET_URL, IMAGE_BASE, framesToGif, guessAccessory, search, toSlug, type SourceExercise } from '../../src/logic/exerciseSource.ts'
import { DATASET_URL, IMAGE_BASE } from '../../src/logic/exerciseSource.ts'

export interface Deps {
  fetch: typeof fetch
  contentDir: string
  log: (msg: string) => void
}

export interface Options {
  /** id propio (por defecto, derivado del nombre en inglés). */
  id?: string
  /** Nombre en español. Si no se da, queda "[Traducir] ..." para editarlo. */
  name?: string
  increment?: number
  accessory?: string
  pulleyHeight?: string
}

async function getBytes(f: typeof fetch, url: string): Promise<Uint8Array> {
  const r = await f(url)
  if (!r.ok) throw new Error(`No se pudo descargar ${url} (HTTP ${r.status})`)
  return new Uint8Array(await r.arrayBuffer())
}

export type Result =
  | { kind: 'added'; exercise: Exercise; gifPath: string }
  | { kind: 'none' }
  | { kind: 'many'; candidates: SourceExercise[] }
  | { kind: 'exists'; id: string }

export async function addExercise(query: string, opts: Options, deps: Deps): Promise<Result> {
  deps.log(`Buscando "${query}" en free-exercise-db…`)
  const r = await deps.fetch(DATASET_URL)
  if (!r.ok) throw new Error(`No se pudo leer la base de datos (HTTP ${r.status})`)
  const all = (await r.json()) as SourceExercise[]
  const found = search(all, query)
  if (found.length === 0) return { kind: 'none' }
  if (found.length > 1) return { kind: 'many', candidates: found.slice(0, 12) }
  const src = found[0]

  const file = join(deps.contentDir, 'exercises.json')
  const data = JSON.parse(readFileSync(file, 'utf8')) as ExercisesFile
  const id = opts.id ?? toSlug(src.name)
  if (data.exercises.some((e) => e.id === id)) return { kind: 'exists', id }

  deps.log(`Descargando ${src.images.length} fotogramas de "${src.name}"…`)
  const jpgs = await Promise.all(src.images.map((p) => getBytes(deps.fetch, IMAGE_BASE + p)))
  const gifRel = `media/gifs/${id}.gif`
  mkdirSync(join(deps.contentDir, 'media', 'gifs'), { recursive: true })
  writeFileSync(join(deps.contentDir, gifRel), framesToGif(jpgs))

  const exercise: Exercise = {
    id,
    name: opts.name ?? `[Traducir] ${src.name}`,
    photo: null,
    accessory: opts.accessory ?? guessAccessory(src.name),
    pulleyHeight: opts.pulleyHeight ?? null,
    weightIncrement: opts.increment ?? 2.5,
    muscles: musclesFromSource(src.primaryMuscles, src.secondaryMuscles, src.name),
    media: {
      type: 'gif',
      src: gifRel,
      credit: 'Animación: free-exercise-db (dominio público)',
    },
    note: 'Importado. Revisa nombre, accesorio, altura de la polea e incremento, y añade la foto de la máquina.',
    source: {
      db: 'free-exercise-db',
      id: src.id,
      name: src.name,
      license: 'Unlicense (dominio público)',
      url: `https://github.com/yuhonas/free-exercise-db/tree/main/exercises/${src.id}`,
    },
  }
  data.exercises.push(exercise)
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
  return { kind: 'added', exercise, gifPath: gifRel }
}

export const exists = existsSync
