/**
 * Enlaces personales: …/#yoli o …/#yoli.<código>
 * El perfil queda elegido sin pasar por la pantalla de elegir persona. El código opcional
 * es el que autoriza a ese móvil a enviar sus entrenos al dashboard.
 */
export interface ProfileLink {
  profileId: string
  token: string | null
}

export function parseProfileLink(hash: string, profileIds: string[]): ProfileLink | null {
  let raw: string
  try {
    raw = decodeURIComponent(hash.replace(/^#\/?/, '')).trim()
  } catch {
    return null // Enlace cortado o mal copiado (p. ej. acaba en "%").
  }
  if (!raw) return null
  const [id, token] = raw.split('.', 2)
  const profileId = profileIds.find((p) => p.toLowerCase() === id.toLowerCase())
  if (!profileId) return null
  return { profileId, token: token && /^[A-Za-z0-9_-]{8,64}$/.test(token) ? token : null }
}

export function buildProfileLink(appUrl: string, profileId: string, token?: string | null): string {
  const base = appUrl.replace(/#.*$/, '')
  return `${base}#${profileId}${token ? `.${token}` : ''}`
}
