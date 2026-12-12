import { profiles } from '../content'
import { BackBar } from '../components/BackBar'
import { InstallCard } from '../pwa/InstallCard'

interface Props {
  onPick: (id: string) => void
  /** Al cambiar de persona desde Ajustes: botón "Volver" y se marca quién es ahora. */
  onBack?: () => void
  current?: string
}

export function ProfilePicker({ onPick, onBack, current }: Props) {
  return (
    <main className="screen picker">
      {onBack ? <BackBar onBack={onBack} /> : <InstallCard />}
      <div className="picker__head">
        <img className="picker__logo" src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="GarguayoFit" width={72} height={72} />
        <h1 className="picker__title">¿Quién va a entrenar?</h1>
        <p className="picker__lead">{onBack ? 'Toca otro nombre para cambiar, o vuelve atrás para seguir igual.' : 'Toca tu nombre. Solo se pregunta esta vez.'}</p>
      </div>
      <ul className="picker__list">
        {profiles.filter((p) => onBack || !p.hidden).map((p) => (
          <li key={p.id}>
            <button type="button" className="picker__btn" aria-current={p.id === current ? 'true' : undefined} onClick={() => onPick(p.id)}>
              <span className="picker__avatar" aria-hidden>
                {p.name.charAt(0)}
              </span>
              <span className="picker__name">{p.name}</span>
              {p.id === current && <span className="picker__now">Ahora</span>}
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
