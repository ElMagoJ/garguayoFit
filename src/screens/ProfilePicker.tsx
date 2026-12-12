import { profiles } from '../content'
import { InstallCard } from '../pwa/InstallCard'

export function ProfilePicker({ onPick }: { onPick: (id: string) => void }) {
  return (
    <main className="screen picker">
      <InstallCard />
      <div className="picker__head">
        <img className="picker__logo" src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="GarguayoFit" width={72} height={72} />
        <h1 className="picker__title">¿Quién va a entrenar?</h1>
        <p className="picker__lead">Toca tu nombre. Solo se pregunta esta vez.</p>
      </div>
      <ul className="picker__list">
        {profiles.filter((p) => !p.hidden).map((p) => (
          <li key={p.id}>
            <button type="button" className="picker__btn" onClick={() => onPick(p.id)}>
              <span className="picker__avatar" aria-hidden>
                {p.name.charAt(0)}
              </span>
              <span className="picker__name">{p.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
