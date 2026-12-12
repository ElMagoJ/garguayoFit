import { profiles } from '../content'
import { InstallCard } from '../pwa/InstallCard'

const tints = ['#1F45D6', '#13723A', '#8A3FFC']

export function ProfilePicker({ onPick }: { onPick: (id: string) => void }) {
  return (
    <main className="screen picker">
      <InstallCard />
      <div className="picker__head">
        <h1 className="picker__title">¿Quién va a entrenar?</h1>
        <p className="picker__lead">Toca tu nombre. Solo se pregunta esta vez.</p>
      </div>
      <ul className="picker__list">
        {profiles.filter((p) => !p.hidden).map((p, k) => (
          <li key={p.id}>
            <button type="button" className="picker__btn" onClick={() => onPick(p.id)}>
              <span className="picker__avatar" style={{ background: tints[k % tints.length] }} aria-hidden>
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
