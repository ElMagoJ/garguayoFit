import { describe, expect, it } from 'vitest'
import { buildProfileLink, parseProfileLink } from '../src/logic/link'

const ids = ['jaco', 'yoli', 'celia']

describe('enlaces personales', () => {
  it('reconoce el perfil', () => expect(parseProfileLink('#yoli', ids)).toEqual({ profileId: 'yoli', token: null }))
  it('ignora mayúsculas y la barra', () => expect(parseProfileLink('#/Celia', ids)?.profileId).toBe('celia'))
  it('lee el código de sincronización', () =>
    expect(parseProfileLink('#jaco.Ab3_k9-ZZqp2', ids)).toEqual({ profileId: 'jaco', token: 'Ab3_k9-ZZqp2' }))
  it('descarta códigos raros', () => expect(parseProfileLink('#jaco.<script>', ids)?.token).toBeNull())
  it('perfil desconocido o vacío → null', () => {
    expect(parseProfileLink('#pepe', ids)).toBeNull()
    expect(parseProfileLink('', ids)).toBeNull()
  })
  it('construye el enlace', () =>
    expect(buildProfileLink('https://x.github.io/garguayofit/#old', 'yoli', 'abcdefgh')).toBe('https://x.github.io/garguayofit/#yoli.abcdefgh'))
})
