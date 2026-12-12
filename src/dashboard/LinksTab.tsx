import { useState } from 'react'
import { profiles } from '../content'
import { buildProfileLink } from '../logic/link'
import type { DashboardApi, TokenRow } from './api'
import { appUrlFrom } from './logic'

export function LinksTab({ api, tokens, onChange }: { api: DashboardApi; tokens: TokenRow[]; onChange: () => void }) {
  const appUrl = appUrlFrom(location.href)
  const [copied, setCopied] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(text)
    setTimeout(() => setCopied(null), 1800)
  }

  return (
    <div className="stack">
      <section className="panel">
        <header className="panel__head">
          <h2>Enlaces personales</h2>
          <p className="muted">
            Mándale a cada uno su enlace y que lo abra en Chrome en su móvil. La app queda con su nombre (sin elegir persona) y sus entrenos llegan aquí.
            El código del enlace es lo que le permite enviar datos: si alguien lo pierde, bórralo y genera otro.
          </p>
        </header>
        <div className="people">
          {profiles.map((p) => {
            const mine = tokens.filter((t) => t.profileId === p.id).sort((a, b) => b.createdAt - a.createdAt)
            return (
              <article key={p.id} className="person">
                <h3>{p.name}</h3>
                {mine.length === 0 && <p className="muted">Sin enlace todavía.</p>}
                {mine.map((t) => {
                  const link = buildProfileLink(appUrl, p.id, t.token)
                  return (
                    <div key={t.token} className="link-row">
                      <code className="link-row__url">{link}</code>
                      <div className="link-row__actions">
                        <button type="button" className="btn btn--primary" onClick={() => copy(link)}>
                          {copied === link ? '¡Copiado!' : 'Copiar'}
                        </button>
                        <a className="btn btn--ghost" href={`https://wa.me/?text=${encodeURIComponent(`Tu app del gimnasio, ábrela en Chrome: ${link}`)}`} target="_blank" rel="noreferrer">
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          className="btn btn--danger-ghost"
                          onClick={async () => {
                            if (!confirm(`¿Borrar este enlace de ${p.name}? Su móvil dejará de enviar entrenos hasta que abra uno nuevo.`)) return
                            await api.deleteToken(t.token)
                            onChange()
                          }}
                        >
                          Borrar
                        </button>
                      </div>
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await api.createToken(p.id)
                      onChange()
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  {mine.length ? 'Generar otro enlace' : 'Generar enlace'}
                </button>
              </article>
            )
          })}
        </div>
        <p className="muted small">Dirección de la app: {appUrl}</p>
      </section>
    </div>
  )
}
