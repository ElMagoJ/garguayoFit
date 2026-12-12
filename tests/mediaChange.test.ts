import { describe, expect, it } from 'vitest'
import { applyMediaChange, kindOf, newPath } from '../src/logic/mediaChange'

const file = (exercises: unknown[]) => JSON.stringify({ exercises }, null, 2) + '\n'
const ex = (id: string, src: string, photo: string | null = null) => ({
  id, name: id, photo, accessory: null, pulleyHeight: null, weightIncrement: 2.5,
  media: { type: 'gif', src, credit: 'Animación: free-exercise-db (dominio público)' },
  source: { db: 'free-exercise-db', id: 'X', name: 'X', license: 'Unlicense', url: 'u' },
})

describe('cambiar foto o animación desde el panel', () => {
  it('sube un vídeo propio: pasa a tipo vídeo, quita la fuente y avisa del GIF que sobra', () => {
    const r = applyMediaChange(file([ex('a', 'media/gifs/a.gif')]), 'a', 'media', 'media/videos/a-x.mp4')
    const a = JSON.parse(r.json).exercises[0]
    expect(a.media).toEqual({ type: 'video', src: 'media/videos/a-x.mp4', poster: null })
    expect(a.source).toBeUndefined()
    expect(r.unused).toEqual(['media/gifs/a.gif'])
  })

  it('no borra un archivo que otro ejercicio sigue usando', () => {
    const r = applyMediaChange(file([ex('a', 'media/gifs/comun.gif'), ex('b', 'media/gifs/comun.gif')]), 'a', 'media', 'media/gifs/a-y.gif', 'crédito')
    expect(r.unused).toEqual([])
    expect(JSON.parse(r.json).exercises[0].media.credit).toBe('crédito')
  })

  it('cambia solo la foto de la máquina', () => {
    const r = applyMediaChange(file([ex('a', 'media/gifs/a.gif', 'media/photos/a.jpg')]), 'a', 'photo', 'media/photos/a-z.jpg')
    const a = JSON.parse(r.json).exercises[0]
    expect(a.photo).toBe('media/photos/a-z.jpg')
    expect(a.media.src).toBe('media/gifs/a.gif')
    expect(r.unused).toEqual(['media/photos/a.jpg'])
  })

  it('rutas y tipos de archivo', () => {
    expect(newPath('curl', 'media', 'Mi Video.MP4', 36)).toBe('media/videos/curl-10.mp4')
    expect(newPath('curl', 'photo', 'foto.jpeg', 36)).toBe('media/photos/curl-10.jpg')
    expect(kindOf('x.mov')).toBeNull()
    expect(() => applyMediaChange(file([]), 'nada', 'photo', 'p')).toThrow()
  })
})
