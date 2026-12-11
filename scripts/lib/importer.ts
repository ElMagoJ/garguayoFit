/**
 * Importador de ejercicios desde free-exercise-db (https://github.com/yuhonas/free-exercise-db),
 * dominio público (Unlicense). Ver DECISIONS.md → "Importador".
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as gifencNs from 'gifenc'
import jpeg from 'jpeg-js'
import type { Exercise, ExercisesFile } from '../../src/logic/contentSchema.ts'

// gifenc trae build CommonJS (Node) y ESM (Vitest): según quién lo cargue, las funciones
// están en el namespace o en `default`.
type GifencApi = Pick<typeof gifencNs, 'GIFEncoder' | 'applyPalette' | 'quantize'>
const ns = gifencNs as GifencApi & { default?: GifencApi }
const { GIFEncoder, applyPalette, quantize } = typeof ns.quantize === 'function' ? ns : ns.default!

export const DATASET_URL = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json'
export const IMAGE_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

export interface SourceExercise {
  id: string
  name: string
  equipment: string | null
  images: string[]
  instructions?: string[]
}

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

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

export const toSlug = (s: string) => norm(s).replace(/ /g, '-')

/** Coincidencia exacta por id o nombre; si no, ejercicios que contienen todas las palabras. */
export function search(all: SourceExercise[], query: string): SourceExercise[] {
  const q = norm(query)
  const exact = all.filter((e) => norm(e.id) === q || norm(e.name) === q)
  if (exact.length) return exact
  const words = q.split(' ').filter(Boolean)
  return all
    .filter((e) => {
      const hay = norm(`${e.name} ${e.id}`)
      return words.every((w) => hay.includes(w))
    })
    .sort((a, b) => a.name.length - b.name.length)
}

/** Accesorio deducido del nombre en inglés (borrador; se revisa a mano). */
export function guessAccessory(name: string): string | null {
  const n = norm(name)
  const map: [RegExp, string][] = [
    [/\brope\b/, 'Cuerda'],
    [/\bv bar\b/, 'Agarre en V'],
    [/\bstraight bar\b/, 'Barra recta'],
    [/\bez bar\b|\bez curl\b/, 'Barra Z'],
    [/\bstirrup\b|\bsingle arm\b|\bone arm\b/, 'Maneral de una mano'],
    [/\bankle\b/, 'Tobillera'],
  ]
  return map.find(([re]) => re.test(n))?.[1] ?? null
}

/** Combina fotogramas JPG en un GIF animado que se repite. */
export function framesToGif(jpgs: Uint8Array[], delayMs = 900): Uint8Array {
  const decoded = jpgs.map((b) => jpeg.decode(b, { useTArray: true, formatAsRGBA: true }))
  const { width, height } = decoded[0]
  const frames = decoded.filter((d) => d.width === width && d.height === height)
  // Paleta común a partir de todos los fotogramas, para que no parpadee.
  const joined = new Uint8Array(frames.reduce((n, f) => n + f.data.length, 0))
  let off = 0
  for (const f of frames) {
    joined.set(f.data, off)
    off += f.data.length
  }
  const palette = quantize(joined, 256)
  const gif = GIFEncoder()
  for (const f of frames) gif.writeFrame(applyPalette(f.data, palette), width, height, { palette, delay: delayMs, repeat: 0 })
  gif.finish()
  return gif.bytes()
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
