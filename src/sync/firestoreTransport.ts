/**
 * Transporte real: Firestore "lite" (solo peticiones REST, sin caché propia: de eso ya se ocupa IndexedDB).
 * Se carga bajo demanda para que la app no pese más si Firebase no está configurado.
 */
import type { FirebaseOptions } from 'firebase/app'
import type { RemoteRaw, SessionDoc, SyncTransport } from './types'

export async function createFirestoreTransport(config: FirebaseOptions): Promise<SyncTransport> {
  const [{ initializeApp, getApps }, fs] = await Promise.all([import('firebase/app'), import('firebase/firestore/lite')])
  const app = getApps()[0] ?? initializeApp(config)
  const firestore = fs.getFirestore(app)
  return {
    async pushSession(token: string, key: string, doc: SessionDoc) {
      await fs.setDoc(fs.doc(firestore, 'inbox', token, 'sessions', key), doc)
    },
    async fetchRemote(profileId: string): Promise<RemoteRaw> {
      const [plan, edits] = await Promise.all([
        fs.getDoc(fs.doc(firestore, 'plans', profileId)),
        fs.getDoc(fs.doc(firestore, 'catalog', 'edits')),
      ])
      return {
        // null = el dashboard no tiene rutina para esta persona: se usa la empaquetada.
        plans: { [profileId]: plan.exists() ? plan.data() : null },
        edits: edits.exists() ? (edits.data().exercises ?? {}) : {},
      }
    },
  }
}
