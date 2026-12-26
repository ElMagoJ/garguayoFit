import { afterEach, describe, expect, it, vi } from 'vitest'
import { commit } from '../src/dashboard/github'

afterEach(() => vi.unstubAllGlobals())

describe('publicar en GitHub desde el panel', () => {
  it('hace un solo commit en main: blobs, árbol, commit y mueve la rama sin forzar', async () => {
    const calls: { method: string; url: string; body?: Record<string, unknown> }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      const body = init.body ? JSON.parse(String(init.body)) : undefined
      calls.push({ method, url: url.replace('https://api.github.com/repos/ElMagoJ/garguayoFit', ''), body })
      const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 })
      if (url.endsWith('/git/ref/heads/main')) return json({ object: { sha: 'P' } })
      if (url.endsWith('/git/commits/P')) return json({ tree: { sha: 'T0' } })
      if (url.endsWith('/git/blobs')) return json({ sha: `B${calls.length}` })
      if (url.endsWith('/git/trees')) return json({ sha: 'T1' })
      if (url.endsWith('/git/commits')) return json({ sha: 'C' })
      if (url.endsWith('/git/refs/heads/main')) return json({})
      return new Response('', { status: 500 })
    })
    const sha = await commit('tok', 'msg', [
      { path: 'content/media/gifs/a.gif', bytes: new Uint8Array([71, 73, 70]) },
      { path: 'content/exercises.json', text: '{"ñ":1}' },
      { path: 'content/media/gifs/viejo.gif', delete: true },
    ], 'P')
    expect(sha).toBe('C')
    const tree = calls.find((c) => c.url === '/git/trees')!.body!
    expect(tree.base_tree).toBe('T0')
    expect((tree.tree as { path: string; sha: string | null }[]).map((t) => [t.path, t.sha === null])).toEqual([
      ['content/media/gifs/a.gif', false],
      ['content/exercises.json', false],
      ['content/media/gifs/viejo.gif', true],
    ])
    const blobs = calls.filter((c) => c.url === '/git/blobs').map((c) => c.body!.content)
    expect(blobs).toEqual([btoa('GIF'), btoa(String.fromCharCode(...new TextEncoder().encode('{"ñ":1}')))])
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', url: '/git/refs/heads/main', body: { sha: 'C', force: false } })
  })

  const fake = (patch: () => Response | Promise<Response>, head: string) =>
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      if (init.method === 'PATCH') return patch()
      const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 })
      if (url.endsWith('/git/ref/heads/main')) return json({ object: { sha: head } })
      if (url.endsWith('/git/commits') && init.method === 'POST') return json({ sha: 'C' })
      return json({ sha: 'X', tree: { sha: 'T0' } })
    })
  const cut = () => Promise.reject(new TypeError('Failed to fetch'))

  it('si se corta la respuesta pero GitHub ya lo guardó, está hecho (no se duplica al reintentar)', async () => {
    fake(cut, 'C')
    expect(await commit('tok', 'm', [], 'P')).toBe('C')
  })

  it('si se corta y no se guardó, falla con un mensaje claro', async () => {
    fake(cut, 'P')
    await expect(commit('tok', 'm', [], 'P')).rejects.toThrow(/conexión/)
  })

  it('si alguien publicó entretanto, no lo pisa y lo explica', async () => {
    fake(() => new Response('{"message":"Update is not a fast forward"}', { status: 422 }), 'OTRO')
    await expect(commit('tok', 'm', [], 'P')).rejects.toThrow(/otra cosa a la vez/)
  })
})
