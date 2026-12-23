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

/** Ancho máximo de las animaciones: van todas dentro de la app y cada móvil se las descarga enteras. */
const GIF_MAX_WIDTH = 640

interface Bitmap {
  width: number
  height: number
  data: Uint8Array
}

/** Reduce la imagen promediando los píxeles que caen en cada uno nuevo. Nunca la amplía. */
export function shrink(img: Bitmap, maxWidth = GIF_MAX_WIDTH): Bitmap {
  if (img.width <= maxWidth) return img
  const k = img.width / maxWidth
  const width = maxWidth
  const height = Math.round(img.height / k)
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y * k)
    const y1 = Math.min(img.height, Math.max(y0 + 1, Math.ceil((y + 1) * k)))
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x * k)
      const x1 = Math.min(img.width, Math.max(x0 + 1, Math.ceil((x + 1) * k)))
      const sum = [0, 0, 0, 0]
      let total = 0
      for (let sy = y0; sy < y1; sy++) {
        const wy = Math.min(sy + 1, (y + 1) * k) - Math.max(sy, y * k)
        for (let sx = x0; sx < x1; sx++) {
          const w = wy * (Math.min(sx + 1, (x + 1) * k) - Math.max(sx, x * k))
          if (w <= 0) continue
          const i = (sy * img.width + sx) * 4
          for (let c = 0; c < 4; c++) sum[c] += img.data[i + c] * w
          total += w
        }
      }
      for (let c = 0; c < 4; c++) data[(y * width + x) * 4 + c] = Math.round(sum[c] / total)
    }
  }
  return { width, height, data }
}

/** Combina fotogramas JPG en un GIF animado que se repite. */
export function framesToGif(jpgs: Uint8Array[], delayMs = 900): Uint8Array {
  const decoded = jpgs.map((b) => shrink(jpeg.decode(b, { useTArray: true, formatAsRGBA: true })))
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

