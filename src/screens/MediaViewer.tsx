import { Clapperboard, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { mediaUrl } from '../content'
import type { Exercise } from '../logic/contentSchema'

/** Fotogramas sueltos (p. ej. inicio y final del movimiento) animados como un GIF. */
function Flipbook({ frames, alt }: { frames: string[]; alt: string }) {
  const [k, setK] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setK((x) => (x + 1) % frames.length), 900)
    return () => window.clearInterval(id)
  }, [frames.length])
  return (
    <div className="flipbook">
      {frames.map((f, i) => (
        <img key={f} src={f} alt={i === 0 ? alt : ''} className={i === k ? 'is-on' : ''} />
      ))}
    </div>
  )
}

export function MediaViewer({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const m = exercise.media
  const src = mediaUrl(m.src)
  const frames = m.type === 'gif' ? (m.frames ?? []).map(mediaUrl).filter((x): x is string => !!x) : []
  const alt = `Cómo se hace: ${exercise.name}`

  let content
  if (m.type === 'video' && src) {
    content = <video className="media__video" src={src} poster={mediaUrl(m.poster) ?? undefined} controls autoPlay muted loop playsInline />
  } else if (m.type === 'gif' && src) {
    content = <img className="media__gif" src={src} alt={alt} />
  } else if (m.type === 'gif' && frames.length) {
    content = <Flipbook frames={frames} alt={alt} />
  } else {
    content = (
      <div className="media__placeholder">
        <Clapperboard size={56} strokeWidth={1.75} aria-hidden />
        <p className="media__ph-title">{m.type === 'video' ? 'Vídeo pendiente de grabar' : 'Animación pendiente'}</p>
        <p>Mientras tanto, fíjate en la foto de la máquina.</p>
      </div>
    )
  }

  return (
    <div className="overlay overlay--dark" role="dialog" aria-modal="true" aria-label={alt}>
      <div className="media">
        <h2 className="media__title">{exercise.name}</h2>
        <div className="media__stage">{content}</div>
        {m.type === 'gif' && m.credit && <p className="media__credit">{m.credit}</p>}
      </div>
      <div className="overlay__footer">
        <button type="button" className="btn btn--block btn--xl btn--light" onClick={onClose} autoFocus>
          <X size={32} strokeWidth={2.75} aria-hidden />
          Cerrar
        </button>
      </div>
    </div>
  )
}
