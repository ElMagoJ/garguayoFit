/**
 * Añade un ejercicio desde free-exercise-db (dominio público) a content/.
 *
 *   npm run add-exercise -- "rope pushdown"
 *   npm run add-exercise -- "Triceps_Pushdown_-_Rope_Attachment" --name "Polea alta con cuerda: empujar hacia abajo" --increment 2.5
 *
 * Opciones: --id <id> --name "<nombre en español>" --increment <kg> --accessory "<texto>" --pulley "<texto>"
 */
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { addExercise } from './lib/importer.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    id: { type: 'string' },
    name: { type: 'string' },
    increment: { type: 'string' },
    accessory: { type: 'string' },
    pulley: { type: 'string' },
  },
})

const query = positionals.join(' ').trim()
if (!query) {
  console.error('Uso: npm run add-exercise -- "<nombre o id en inglés>" [--name "Nombre en español"] [--increment 2.5]')
  process.exit(1)
}

const result = await addExercise(
  query,
  {
    id: values.id,
    name: values.name,
    increment: values.increment ? Number(values.increment.replace(',', '.')) : undefined,
    accessory: values.accessory,
    pulleyHeight: values.pulley,
  },
  { fetch, contentDir: resolve(import.meta.dirname, '..', 'content'), log: console.log },
)

switch (result.kind) {
  case 'none':
    console.error(`No he encontrado nada con "${query}". Prueba con palabras en inglés (p. ej. "rope pushdown", "leg press").`)
    process.exit(2)
    break
  case 'many':
    console.error(`Hay varios ejercicios con "${query}". Repite con el id exacto:\n`)
    for (const c of result.candidates) console.error(`  ${c.id.padEnd(48)} ${c.name}`)
    process.exit(2)
    break
  case 'exists':
    console.error(`Ya existe un ejercicio con id "${result.id}". Usa --id para darle otro.`)
    process.exit(3)
    break
  case 'added':
    console.log(`\n✅ Añadido "${result.exercise.id}" con su GIF en content/${result.gifPath}`)
    console.log('   Ahora edita content/exercises.json: nombre en español, accesorio, altura de la polea e incremento.')
    console.log('   Luego añádelo a una rutina en content/routines.json.')
}
