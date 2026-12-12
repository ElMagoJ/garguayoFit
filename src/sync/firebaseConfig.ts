/**
 * Configuración de Firebase. PEGA AQUÍ el objeto `firebaseConfig` de tu proyecto
 * (Consola de Firebase → ⚙ Configuración del proyecto → Tus apps → app web).
 *
 * Es público por diseño (va dentro de la app); la seguridad la ponen las reglas de firestore.rules.
 * Mientras sea `null`, la app funciona igual pero solo en local: ni recibe rutinas ni envía entrenos.
 */
import type { FirebaseOptions } from 'firebase/app'

export const firebaseConfig: FirebaseOptions | null = null
