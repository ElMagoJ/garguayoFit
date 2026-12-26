/** Dashboard contra Firebase: inicio de sesión con Google + Firestore. Ver firestore.rules. */
import type { FirebaseOptions } from 'firebase/app'
import type { Routine } from '../logic/contentSchema'
import type { ExerciseEdit, RemotePlan } from '../logic/remoteContent'
import { cleanSession } from '../sync/cleanSession'
import type { DashboardApi, TokenRow } from './api'
import { newToken } from './logic'

export async function createFirebaseApi(config: FirebaseOptions): Promise<DashboardApi> {
  const [{ initializeApp }, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')])
  const app = initializeApp(config)
  const a = auth.getAuth(app)
  const db = fs.getFirestore(app)
  const uid = () => {
    if (!a.currentUser) throw new Error('No has iniciado sesión.')
    return a.currentUser.uid
  }

  return {
    mode: 'firebase',
    onUser: (cb) => auth.onAuthStateChanged(a, (u) => cb(u ? { uid: u.uid, name: u.displayName ?? u.email ?? u.uid } : null)),
    async signIn() {
      await auth.signInWithPopup(a, new auth.GoogleAuthProvider())
    },
    signOut: () => auth.signOut(a),
    async adminStatus() {
      const me = await fs.getDoc(fs.doc(db, 'admins', uid()))
      if (me.exists()) return 'admin'
      const lock = await fs.getDoc(fs.doc(db, 'meta', 'lock'))
      return lock.exists() ? 'denied' : 'claimable'
    },
    async claimAdmin() {
      const b = fs.writeBatch(db)
      b.set(fs.doc(db, 'admins', uid()), { createdAt: Date.now() })
      b.set(fs.doc(db, 'meta', 'lock'), { owner: uid(), createdAt: Date.now() })
      await b.commit()
    },
    async listSessions() {
      const snap = await fs.getDocs(fs.collectionGroup(db, 'sessions'))
      return snap.docs.map((d) => cleanSession(d.data())).filter((s) => s !== null)
    },
    async getPlans() {
      const snap = await fs.getDocs(fs.collection(db, 'plans'))
      return Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as RemotePlan]))
    },
    async savePlan(profileId: string, routine: Routine) {
      await fs.setDoc(fs.doc(db, 'plans', profileId), { routine, updatedAt: Date.now() })
    },
    async deletePlan(profileId) {
      await fs.deleteDoc(fs.doc(db, 'plans', profileId))
    },
    async getEdits() {
      const d = await fs.getDoc(fs.doc(db, 'catalog', 'edits'))
      return (d.exists() ? d.data().exercises : {}) as Record<string, ExerciseEdit>
    },
    async saveEdits(edits) {
      await fs.setDoc(fs.doc(db, 'catalog', 'edits'), { exercises: edits, updatedAt: Date.now() })
    },
    async listTokens() {
      const snap = await fs.getDocs(fs.collection(db, 'tokens'))
      return snap.docs.map((d) => ({ token: d.id, ...(d.data() as Omit<TokenRow, 'token'>) }))
    },
    async createToken(profileId) {
      const row = { token: newToken(), profileId, createdAt: Date.now() }
      await fs.setDoc(fs.doc(db, 'tokens', row.token), { profileId, createdAt: row.createdAt })
      return row
    },
    async deleteToken(token) {
      await fs.deleteDoc(fs.doc(db, 'tokens', token))
    },
  }
}
