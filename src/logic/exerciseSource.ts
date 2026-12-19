/**
 * Fuente libre de ejercicios: free-exercise-db (https://github.com/yuhonas/free-exercise-db),
 * dominio público (Unlicense). Lo usan el importador (npm run add-exercise) y el panel.
 * Sin dependencias de Node: funciona también en el navegador.
 */
import * as gifencNs from 'gifenc'
import jpeg from 'jpeg-js'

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
  primaryMuscles?: string[]
  secondaryMuscles?: string[]
  instructions?: string[]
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

