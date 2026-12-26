/** Utilidades para publicar contenido desde el panel (base libre de ejercicios y estado del despliegue). */
import { useEffect, useState } from 'react'
import { DATASET_URL, IMAGE_BASE, framesToGif, type SourceExercise } from '../logic/exerciseSource'
import { deployState } from './github'

export const CREDIT = 'Animación: free-exercise-db (dominio público)'

let datasetCache: Promise<SourceExercise[]> | null = null
export const dataset = () =>
  (datasetCache ??= fetch(DATASET_URL).then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
    // Un fallo no se guarda: al volver a buscar se intenta de nuevo.
    .catch(() => {
      datasetCache = null
      throw new Error('No se pudo leer la base libre de ejercicios. Comprueba la conexión y vuelve a buscar.')
    }))

/** Descarga los fotogramas de la base libre y los junta en un GIF. */
export async function sourceGif(ex: SourceExercise): Promise<Uint8Array> {
  const jpgs = await Promise.all(
    ex.images.map(async (p) => {
      const r = await fetch(IMAGE_BASE + p)
      if (!r.ok) throw new Error('No se pudieron descargar los fotogramas de la base libre.')
      return new Uint8Array(await r.arrayBuffer())
    }),
  )
  return framesToGif(jpgs)
}

/** Pregunta a GitHub cada 15 s cómo va la publicación de un commit. */
export function useDeploy(sha: string | null): 'pending' | 'success' | 'failure' | null {
  const [done, setDone] = useState<{ sha: string; state: 'success' | 'failure' } | null>(null)
  useEffect(() => {
    if (!sha) return
    const id = window.setInterval(async () => {
      const s = await deployState(sha)
      if (s !== 'pending') {
        setDone({ sha, state: s })
        window.clearInterval(id)
      }
    }, 15_000)
    return () => window.clearInterval(id)
  }, [sha])
  if (!sha) return null
  return done?.sha === sha ? done.state : 'pending'
}
