# Apunta

PWA para Android (Chrome) con la que mi familia sigue la rutina del gimnasio y apunta peso y veces de cada serie. Todo se guarda en el móvil (IndexedDB). No tiene servidor ni cuentas.

Decisiones y su porqué: [DECISIONS.md](DECISIONS.md). Lo que queda pendiente: [RESUMEN.md](RESUMEN.md) y [QUESTIONS.md](QUESTIONS.md).

## Arrancar

```bash
npm install
npm run dev          # http://localhost:5173 (sin service worker)
```

| Comando | Qué hace |
|---|---|
| `npm run build` | Valida `content/`, comprueba tipos y compila a `dist/` |
| `npm run preview` | Sirve `dist/` (con service worker, como en producción) |
| `npm test` | Tests: progresión, migraciones, sesiones, historial, copia, importador, contenido |
| `npm run lint` | ESLint (incluye las reglas del React Compiler) |
| `npm run check-content` | Solo valida `content/*.json` y que existan los medios |
| `npm run shots` | Capturas a 360×800 y 412×915 con tu Chrome en `docs/screenshots/`. También prueba la actualización y el modo sin conexión |
| `npm run icons` | Regenera los PNG del icono desde `public/icons/favicon.svg` |
| `npm run add-exercise -- "<búsqueda>"` | Importa un ejercicio con su animación (ver abajo) |

Para probarla en el móvil durante el desarrollo, ejecuta `npm run dev -- --host` y abre la IP del PC desde Chrome en el móvil (misma wifi). Para instalarla hace falta HTTPS, así que la prueba de instalación se hace con la versión publicada.

## Contenido: ejercicios y rutinas

Todo el contenido está en `content/` y se empaqueta en la app. **Para cambiar una rutina, edita el JSON y publica**: los móviles verán "Hay una versión nueva" y, al pulsar Actualizar, tendrán la rutina nueva. Su historial no se toca.

### `content/exercises.json`

```jsonc
{
  "exercises": [
    {
      "id": "polea-cuerda-triceps",        // minúsculas, números y guiones; no lo cambies una vez usado (el historial va por id)
      "name": "Polea alta con cuerda: empujar hacia abajo",
      "photo": "media/photos/polea-cuerda.jpg",   // foto de VUESTRA máquina (o null)
      "accessory": "Cuerda",                // o null
      "pulleyHeight": "Arriba del todo",    // o null si no es polea
      "weightIncrement": 2.5,               // lo que sube la máquina en cada paso; 0 = ejercicio sin peso
      "media": { "type": "video", "src": "media/videos/polea-cuerda.mp4", "poster": null },
      "note": "Opcional, solo para ti"
    }
  ]
}
```

- **Vídeo propio:** `"media": { "type": "video", "src": "media/videos/x.mp4" }`. Si `src` es `null`, la app muestra "Vídeo pendiente de grabar". Graba en vertical o cuadrado, en MP4 (H.264) y sin audio si puedes. Que pese poco (unos 2-5 MB): todos los vídeos se descargan a cada móvil para verlos sin conexión.
- **Animación:** `"media": { "type": "gif", "src": "media/gifs/x.gif", "credit": "..." }`. También acepta `"frames": ["a.jpg", "b.jpg"]` en lugar de `src`.
- **Fotos:** JPG o WebP de unos 1200 px de ancho. Se ven recortadas a 16:10.

### `content/routines.json`

```jsonc
{
  "profiles": [
    { "id": "madre", "name": "Mamá", "routine": "rutina-madre" }   // no cambies el id del perfil: su historial va por id
  ],
  "routines": [
    {
      "id": "rutina-madre",
      "name": "Rutina de mamá",
      "days": [
        {
          "id": "A",
          "name": "Día A",
          "exercises": [
            { "exercise": "polea-cuerda-triceps", "sets": 3, "reps": [10, 12] },
            { "exercise": "prensa", "sets": 3, "reps": [12, 15], "startWeight": 40 }
          ]
        }
      ]
    }
  ]
}
```

- `sets`: número de series. `reps`: rango `[mínimo, máximo]` de veces. Es el rango de la doble progresión.
- `startWeight` (opcional): peso con el que aparece el ejercicio la primera vez. Sin él, empieza en 0 y la app les pide que elijan el peso.
- Los días se hacen en orden (A → B → A…), sin importar el día de la semana.
- **Quita los datos de prueba** (`"sample": true` y los ejercicios `ejemplo-*`) cuando pongas los reales.
- `npm run build` no compila si hay un ejercicio que no existe, un rango al revés o un medio que falta, y te dice cuál.

## Importador de ejercicios

Para añadir un ejercicio que no puedes grabar, con una animación de [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (dominio público, 880 ejercicios, en inglés):

```bash
npm run add-exercise -- "seated cable rows"
npm run add-exercise -- "Triceps_Pushdown_-_Rope_Attachment" --name "Polea alta con cuerda: empujar hacia abajo" --increment 2.5
```

- Busca por id exacto, por nombre exacto o por todas las palabras. Si hay varias coincidencias, lista los ids y no toca nada. Repite con el id.
- Descarga las 2 fotos del movimiento, las une en un GIF animado en `content/media/gifs/<id>.gif` y añade el ejercicio a `exercises.json`.
- Opciones: `--id`, `--name`, `--increment`, `--accessory`, `--pulley`.
- Después: revisa el nombre (si no pasaste `--name` queda `[Traducir] ...`), el accesorio, la altura de la polea y el incremento. Añade la foto de la máquina y mételo en una rutina.
- Por qué esta fuente y no ExerciseDB: ver "Importador" en [DECISIONS.md](DECISIONS.md).

## Publicar (GitHub Pages)

1. Crea el repo en GitHub y súbelo (`git remote add origin …` y `git push -u origin main`).
2. En el repo: **Settings → Pages → Source: GitHub Actions**.
3. Cada push a `main` ejecuta `.github/workflows/deploy.yml`: lint, tests, build y publicación en `https://<usuario>.github.io/<repo>/`.
4. Manda ese enlace a tu familia **para que lo abran en Chrome** (si se abre en el navegador de Xiaomi, la app les ofrece "Abrir en Chrome") y que pulsen **Instalar app**.

Elige bien el nombre del repo antes de instalarla: si la URL cambia, la app instalada se queda en la antigua con sus datos.

## Datos y copias

- Todo vive en IndexedDB en cada móvil. Ajustes → **Guardar copia** abre el menú de compartir (WhatsApp, Drive…) con un JSON; **Recuperar copia** lo restaura (sustituye lo que haya).
- Esquema versionado con migraciones en `src/db/schema.ts`. Reglas: no editar versiones publicadas, no borrar tablas con datos y añadir un test por versión en `tests/migrations.test.ts`.

## Estructura

```
content/            ejercicios, rutinas y medios (lo editas tú)
src/
  logic/            lógica pura: progresión, rotación de días, fechas, validación
  db/               Dexie: esquema y migraciones, operaciones, copia de seguridad
  screens/          pantallas (elegir persona, hoy, vídeo, historial, ajustes, hecho)
  components/       tarjeta de ejercicio, serie, +/−, hoja de confirmación
  pwa/              instalación, aviso de actualización, vídeos sin conexión
  styles/           tokens de diseño y estilos
scripts/            importador, validador, capturas, iconos
tests/              Vitest + fake-indexeddb
```
