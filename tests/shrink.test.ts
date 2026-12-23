import { describe, expect, it } from 'vitest'
import { shrink } from '../src/logic/exerciseSource'

const px = (...v: number[]) => new Uint8Array(v.flatMap((g) => [g, g, g, 255]))

describe('shrink', () => {
  it('no toca las imágenes que ya caben', () => {
    const img = { width: 2, height: 1, data: px(0, 100) }
    expect(shrink(img, 2)).toBe(img)
  })
  it('promedia y mantiene la proporción', () => {
    const out = shrink({ width: 4, height: 2, data: px(0, 100, 200, 200, 0, 100, 200, 200) }, 2)
    expect([out.width, out.height]).toEqual([2, 1])
    expect([...out.data]).toEqual([50, 50, 50, 255, 200, 200, 200, 255])
  })
  it('reparte los píxeles que caen a medias', () => {
    const out = shrink({ width: 3, height: 3, data: px(0, 90, 0, 0, 90, 0, 0, 90, 0) }, 2)
    expect([out.width, out.height]).toEqual([2, 2])
    expect(out.data[0]).toBe(30)
    expect(out.data[4]).toBe(30)
  })
})
