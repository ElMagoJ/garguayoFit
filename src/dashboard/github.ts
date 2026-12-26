/**
 * Publicar cambios de contenido (fotos, vídeos, exercises.json) directamente en el repositorio,
 * con una clave de GitHub de grano fino limitada a este repositorio (permiso Contents: escritura).
 * La clave se guarda solo en este navegador (localStorage). Cada guardado es un commit en main,
 * y el workflow de despliegue publica la app sola en un par de minutos.
 */

export const REPO = { owner: 'ElMagoJ', name: 'garguayoFit', branch: 'main' }
const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}`
const KEY = 'garguayofit:githubToken'

export const getToken = () => localStorage.getItem(KEY)
export const setToken = (t: string | null) => (t ? localStorage.setItem(KEY, t.trim()) : localStorage.removeItem(KEY))

class NetworkError extends Error {}

async function gh<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(path.startsWith('http') ? path : API + path, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...init.headers },
  }).catch(() => {
    throw new NetworkError('No se ha podido hablar con GitHub. Comprueba la conexión y vuelve a intentarlo.')
  })
  if (!r.ok) {
    const msg = await r.text().catch(() => '')
    if (r.status === 401) throw new Error('GitHub no acepta la clave: puede que haya caducado o esté mal copiada.')
    if (r.status === 403 || r.status === 404) throw new Error('La clave no tiene permiso para escribir en el repositorio (revisa "Contents: Read and write" y que esté elegido garguayoFit).')
    if (r.status === 409 || (r.status === 422 && /fast.forward/i.test(msg))) throw new Error('Se ha publicado otra cosa a la vez. Vuelve a pulsar el botón: se hará encima de lo último.')
    throw new Error(`GitHub respondió ${r.status}: ${msg.slice(0, 160)}`)
  }
  return r.status === 204 ? (undefined as T) : ((await r.json()) as T)
}

/** Comprueba que la clave sirve para escribir en el repositorio. */
export async function checkToken(token: string): Promise<void> {
  const repo = await gh<{ permissions?: { push?: boolean } }>(token, '')
  if (!repo.permissions?.push) throw new Error('La clave puede leer el repositorio pero no escribir. Dale "Contents: Read and write".')
}

const toBase64 = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
const utf8ToBase64 = (text: string) => toBase64(new TextEncoder().encode(text))
const base64ToUtf8 = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)))

/** Commit en el que está ahora main. Lo que se lee y lo que se publica parten del mismo, para no borrar lo de otro. */
export async function headSha(token: string): Promise<string> {
  // Sin caché: tiene que ser el de ahora.
  return (await gh<{ object: { sha: string } }>(token, `/git/ref/heads/${REPO.branch}`, { cache: 'no-store' })).object.sha
}

/** Lee un archivo de texto del repositorio tal como está en ese commit. */
export async function readText(token: string, path: string, ref: string): Promise<string> {
  const f = await gh<{ content: string }>(token, `/contents/${path}?ref=${ref}`)
  return base64ToUtf8(f.content)
}

export type Change = { path: string; text: string } | { path: string; bytes: Uint8Array } | { path: string; delete: true }

/** Un solo commit en main, encima de `base`, con todos los cambios. Devuelve el sha del commit. */
export async function commit(token: string, message: string, changes: Change[], base: string): Promise<string> {
  const parent = await gh<{ tree: { sha: string } }>(token, `/git/commits/${base}`)
  const tree = await Promise.all(
    changes.map(async (c) => {
      if ('delete' in c) return { path: c.path, mode: '100644', type: 'blob', sha: null }
      const content = 'text' in c ? utf8ToBase64(c.text) : toBase64(c.bytes)
      const blob = await gh<{ sha: string }>(token, '/git/blobs', { method: 'POST', body: JSON.stringify({ content, encoding: 'base64' }) })
      return { path: c.path, mode: '100644', type: 'blob', sha: blob.sha }
    }),
  )
  const newTree = await gh<{ sha: string }>(token, '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: parent.tree.sha, tree }) })
  const created = await gh<{ sha: string }>(token, '/git/commits', {
    method: 'POST',
    body: JSON.stringify({ message, tree: newTree.sha, parents: [base] }),
  })
  // Sin force: si alguien publicó entretanto, falla en vez de pisarlo.
  try {
    await gh(token, `/git/refs/heads/${REPO.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: created.sha, force: false }) })
  } catch (e) {
    // Se cortó la respuesta: si GitHub sí lo guardó, está hecho (reintentar lo duplicaría).
    if (!(e instanceof NetworkError) || (await headSha(token).catch(() => null)) !== created.sha) throw e
  }
  return created.sha
}

/** Estado de la publicación de un commit. El repositorio es público: se consulta sin la clave. */
export async function deployState(sha: string): Promise<'pending' | 'success' | 'failure'> {
  const r = await fetch(`${API}/actions/runs?head_sha=${sha}&per_page=5`, { headers: { Accept: 'application/vnd.github+json' } })
    .then((x) => (x.ok ? x.json() : { workflow_runs: [] }))
    .catch(() => ({ workflow_runs: [] }))
  const run = (r.workflow_runs as { head_sha: string; status: string; conclusion: string | null }[]).find((w) => w.head_sha === sha)
  if (!run || run.status !== 'completed') return 'pending'
  // GitHub cancela una publicación si llega otra más nueva, que ya incluye esta: cuenta la nueva.
  if (run.conclusion === 'cancelled') {
    const latest = await fetch(`${API}/actions/runs?branch=${REPO.branch}&event=push&per_page=1`, { headers: { Accept: 'application/vnd.github+json' } })
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null)
    const last = latest?.workflow_runs?.[0] as { head_sha: string; status: string; conclusion: string | null } | undefined
    if (!last || last.status !== 'completed') return 'pending'
    return last.conclusion === 'success' ? 'success' : 'failure'
  }
  return run.conclusion === 'success' ? 'success' : 'failure'
}
