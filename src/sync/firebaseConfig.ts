/**
 * Configuración de Firebase. PEGA AQUÍ el objeto `firebaseConfig` de tu proyecto
 * (Consola de Firebase → ⚙ Configuración del proyecto → Tus apps → app web).
 *
 * Es público por diseño (va dentro de la app); la seguridad la ponen las reglas de firestore.rules.
 * Con `null`, la app funcionaría igual pero solo en local: ni recibe rutinas ni envía entrenos.
 */
import type { FirebaseOptions } from 'firebase/app'

export const firebaseConfig: FirebaseOptions | null = {
  apiKey: 'AIzaSyAy_kjZaXhVMyCvGmDrto-mgDZz0VktT-o',
  authDomain: 'garguayofit.firebaseapp.com',
  projectId: 'garguayofit',
  storageBucket: 'garguayofit.firebasestorage.app',
  messagingSenderId: '1054129095621',
  appId: '1:1054129095621:web:520dc03c784e0f7aa1c1ac',
}
