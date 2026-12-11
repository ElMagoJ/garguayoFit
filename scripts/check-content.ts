/** Valida content/*.json antes de compilar. Uso: npm run check-content */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { validateContent } from '../src/logic/contentSchema.ts'

const root = resolve(import.meta.dirname, '..', 'content')
const read = (f: string) => JSON.parse(readFileSync(resolve(root, f), 'utf8'))
const errors = validateContent(read('exercises.json'), read('routines.json'), (p) => existsSync(resolve(root, p)))
if (errors.length) {
  console.error('❌ Hay problemas en content/:\n' + errors.map((e) => '  - ' + e).join('\n'))
  process.exit(1)
}
console.log('✅ Contenido correcto.')
