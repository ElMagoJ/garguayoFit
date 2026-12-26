# GarguayoFit

PWA para Android (Chrome) con la que mi familia (Jaco, Yoli y Celia) sigue la rutina del gimnasio y apunta peso y repes de cada serie. Todo se guarda primero en el móvil (IndexedDB) y funciona sin conexión. Si configuras Firebase, además:

- **Panel** en tu ordenador (`dashboard.html`) para ver sus entrenos y su evolución.
- **Editar rutinas y ejercicios desde el panel**, sin tocar código ni publicar: les llega al abrir la app.

Decisiones y su porqué: [DECISIONS.md](DECISIONS.md). Lo que queda pendiente: [RESUMEN.md](RESUMEN.md) y [QUESTIONS.md](QUESTIONS.md).

### Cuando cambian el entreno en el gimnasio
Desde el móvil pueden cambiar un ejercicio por otro o añadir uno, solo para ese día. En el panel, **Resumen → Cambios en el gimnasio** te enseña qué hicieron fuera de su rutina, con «Pasar a su rutina» o «Ignorar».

## Arrancar

```bash
npm install
npm run dev          # http://localhost:5173 (sin service worker)
```

| Comando | Qué hace |
|---|---|
| `npm run panel` | Abre el panel en `http://localhost:5173/dashboard.html` (modo demo si no hay Firebase) |
| `npm run build` | Valida `content/`, comprueba tipos y compila a `dist/` |
| `npm run preview` | Sirve `dist/` (con service worker, como en producción) |
| `npm test` | Tests: progresión, migraciones, sesiones, historial, copia, importador, contenido |
| `npm run lint` | ESLint (incluye las reglas del React Compiler) |
| `npm run check-content` | Solo valida `content/*.json` y que existan los medios |
| `npm run shots` | Capturas a 360×800 y 412×915 con tu Chrome en `docs/screenshots/`. También prueba la actualización y el modo sin conexión |
| `npm run icons` | Regenera los PNG del icono desde `public/icons/favicon.svg` |
| `npm run add-exercise -- "<búsqueda>"` | Importa un ejercicio con su animación (ver abajo) |

Para probarla en el móvil durante el desarrollo, ejecuta `npm run dev -- --host` y abre la IP del PC desde Chrome en el móvil (misma wifi). Para instalarla hace falta HTTPS, así que la prueba de instalación se hace con la versión publicada.

## Enlaces personales

Cada uno abre **su** enlace en Chrome en su móvil e instala la app. Así entra directo en su entreno, sin elegir persona:

- Sin Firebase: `https://<usuario>.github.io/<repo>/#yoli` (`#jaco`, `#yoli`, `#celia`).
- Con Firebase: genéralos en el panel → **Enlaces** (llevan un código para poder enviar sus entrenos). Botones de copiar y de WhatsApp.

> **Perfil de pruebas:** `pruebas` (en `content/routines.json`, con `"hidden": true`) no sale en "¿Quién va a entrenar?"; solo se entra con su enlace del panel. Úsalo para probar en tu móvil sin tocar los datos de la familia. Cualquier perfil puede ocultarse igual.

## Firebase y el panel (para ver sus entrenos y editar rutinas sin código)

**Una vez** (unos 5 minutos):

1. [Consola de Firebase](https://console.firebase.google.com) → **Crear proyecto** (`garguayofit`; Analytics no hace falta).
2. **Firestore Database** → Crear → modo **producción** → región **eur3 (Europa)**.
3. Firestore → **Reglas** → pega el contenido de [`firestore.rules`](firestore.rules) → Publicar.
4. **Authentication** → Comenzar → activa **Google**. En Authentication → Configuración → **Dominios autorizados**, añade `<usuario>.github.io` (`localhost` ya viene).
5. ⚙ Configuración del proyecto → Tus apps → **Web** (`</>`) → copia el objeto `firebaseConfig` en [`src/sync/firebaseConfig.ts`](src/sync/firebaseConfig.ts) (sustituye el `null`). Es público por diseño: la seguridad la ponen las reglas.
6. `npm run panel` → **Entrar con Google** → **Ser el administrador**. Hazlo tú primero: el primero que entra se queda el panel y se cierra para los demás.
7. Panel → **Enlaces** → genera el de cada uno y mándaselo. Publica la app (abajo).

**Día a día**: el panel está en https://elmagoj.github.io/garguayoFit/dashboard.html (o `npm run panel` en local).

**Abrirlo como una app en el PC:**
- En el escritorio hay un acceso **GarguayoFit Panel** (icono de la gata) que lo abre en su propia ventana de Chrome. La primera vez, entra con Google en esa ventana.
- O bien, ábrelo en Chrome o Edge y pulsa **Instalar en el PC** (arriba a la derecha), o el icono de instalar de la barra de direcciones. Queda en el menú Inicio y se puede anclar a la barra de tareas. Zen (Firefox) no instala apps web: usa Chrome o Edge para esto.
- Se actualiza al volver a la ventana si han pasado 10 minutos, o al pulsar «Actualizado hace…» arriba. No lo hace con un temporizador porque cada recarga lee todos los entrenos y Firebase gratis da 50.000 lecturas al día.

| Pestaña | Para qué |
|---|---|
| Resumen | Cómo va cada uno: cuándo fue por última vez, los días de esta semana, semanas seguidas, entrenos y récords del mes, qué día le toca. Debajo, quién está yendo (12 semanas), los últimos récords y «Para revisar» (quien lleva más de una semana sin ir y ejercicios en los que lleva 4 entrenos o más con el mismo peso). Abajo, **Descargar todos los entrenos (CSV)** |
| Por ejercicio | Eliges un ejercicio (p. ej. el press inclinado) y ves a los tres a la vez: mejor serie, último entreno (la serie que decide, resaltada), cambio de peso en 30 días, cuántas veces lo han hecho y **qué les va a proponer la app la próxima vez**. Gráfica comparada y el historial completo |
| Por persona | Todo lo de una persona: evolución de cada ejercicio y cada entreno en detalle |
| Rutinas | Un día cada vez (pestañas arriba). Cada ejercicio con su miniatura y músculos; al pulsarlo se abre un buscador con filtro por músculo para cambiarlo, y «+ Añadir ejercicio» abre el mismo buscador (desde ahí también se crea uno nuevo). Series, rango de repes, "Sube con" (repes en la 2.ª serie para subir; 10 si lo dejas vacío) y peso inicial. A la derecha, **series por músculo** en una vuelta a la rutina, para ver qué queda corto. **Guardar** → les llega la próxima vez que abran la app con conexión. "Copiar a…" para pasar una rutina a otra persona |
| Catálogo | Buscador y filtro por músculo. Al desplegar un ejercicio: nombre que leen, accesorio, altura de la polea, cuánto sube el peso, **músculos**, nota, y cambiar la foto o la animación. **+ Nuevo ejercicio**: nombre, músculos, accesorio… y una animación de la base libre (los músculos se rellenan solos), tu vídeo o nada por ahora; se publica en la app en 2-3 minutos (usa la clave de GitHub) y, al recargar el panel, ya sale en Rutinas |
| Enlaces | Generar, copiar, mandar por WhatsApp o borrar el enlace de cada uno |

- **Incluir Pruebas** (arriba): enseña o esconde tu perfil de pruebas en todo el panel.
- Un **récord** es levantar más peso que nunca en ese ejercicio (con la doble progresión, contar cada repe de más haría que casi todo fueran récords). La primera vez no cuenta. La «mejor serie» de «Por ejercicio» sí tiene en cuenta las repes: más peso, o el mismo con más repes.
- Se puede guardar en marcadores un ejercicio concreto, p. ej. `…/dashboard.html#ejercicio/press-inclinado-smith`.

- Si guardas una rutina con un error, el panel no te deja; y si algo raro llegara a los móviles, lo ignoran y siguen con la última buena.
- Lo que **no** se hace desde el panel: ejercicios con foto o vídeo nuevos (los medios van dentro de la app). Para eso, importador o JSON + publicar, y después ya los eliges en el panel.
- Sin Firebase (o con `?demo` en la URL) el panel abre en **modo demo** con entrenos inventados.

## Contenido empaquetado: ejercicios y rutinas

Todo el contenido base está en `content/` y se empaqueta en la app. Con Firebase, las rutinas se editan mejor desde el panel; el JSON es la rutina de partida (y la única si no usas Firebase). **Para cambiarla por JSON, edítalo y publica**: los móviles verán "Hay una versión nueva" y, al pulsar Actualizar, tendrán la rutina nueva. Su historial no se toca.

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
    { "id": "yoli", "name": "Yoli", "routine": "rutina-yoli" }   // no cambies el id del perfil: su historial y su enlace van por id
  ],
  "routines": [
    {
      "id": "rutina-yoli",
      "name": "Rutina de Yoli",
      "days": [
        {
          "id": "A",
          "name": "Día A",
          "exercises": [
            { "exercise": "polea-cuerda-triceps", "sets": 3, "reps": [10, 12] },
            { "exercise": "prensa", "sets": 3, "reps": [12, 15], "startWeight": 40, "progressAt": 14 }
          ]
        }
      ]
    }
  ]
}
```

- `sets`: número de series (1-10). `reps`: rango `[mínimo, máximo]` de repes.
- **Subida de peso:** si la última vez la **2.ª serie hecha** llegó a 10 repes o más (si se saltaron la 2.ª, cuenta la siguiente; tras 30 días sin hacerlo se repite lo mismo), la próxima sube el incremento de la máquina y vuelve al mínimo de repes. `progressAt` (opcional) cambia ese 10 para un ejercicio.
- **Cardio** (`"kind": "cardio"` en el ejercicio, con `weightIncrement: 0`): se apuntan minutos, velocidad e inclinación por tramos. En la rutina, `"sets": 1, "reps": [1, 1]` y, si quieres, el punto de partida: `"cardio": { "minutes": 20, "speed": 4, "incline": 0 }`. La próxima vez propone lo mismo que la última.
- `startWeight` (opcional): peso con el que aparece el ejercicio la primera vez. Sin él, empieza en 0 y la app les pide que elijan el peso.
- Los días se hacen en orden (A → B → A…), sin importar el día de la semana.
- **Quita los datos de prueba** (`"sample": true` y los ejercicios `ejemplo-*`) cuando pongas los reales.
- `npm run build` no compila si hay un ejercicio que no existe, un rango al revés o un medio que falta, y te dice cuál.

## Importador de ejercicios

> Lo normal ahora es **Catálogo → + Nuevo ejercicio** en el panel. El importador por consola sigue sirviendo y también rellena los músculos.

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

## Pruebas automáticas

- `npm test`: tests de la lógica, incluida una simulación de 12 semanas de uso con despistes (series saltadas, de más, descartes, un mes sin ir…) que comprueba que cada día se propone lo que toca.
- `npm run e2e`: prueba de punta a punta en Chrome con el build de producción y un reloj falso que va pasando días. Firebase está bloqueado: nunca toca los datos de verdad.
- `npm run keyboard`: al escribir un número, ¿se ve? Imita el teclado del móvil.
- `npm run panel`: recorre el panel en modo demo (guardar, borradores, ventanas y anchos de pantalla).
- `npm run shots`: capturas de cada pantalla en tamaño móvil (`docs/screenshots/`).

## Publicar (GitHub Pages)

1. Crea el repo en GitHub y súbelo (`git remote add origin …` y `git push -u origin main`).
2. En el repo: **Settings → Pages → Source: GitHub Actions**.
3. Cada push a `main` ejecuta `.github/workflows/deploy.yml`: lint, tests, build y publicación en `https://<usuario>.github.io/<repo>/`.
4. Manda ese enlace a tu familia **para que lo abran en Chrome** (si se abre en el navegador de Xiaomi, la app les ofrece "Abrir en Chrome") y que pulsen **Instalar app**.

Elige bien el nombre del repo antes de instalarla: si la URL cambia, la app instalada se queda en la antigua con sus datos.

## Datos y copias

- Todo vive en IndexedDB en cada móvil (y, con Firebase, una copia de los entrenos en tu proyecto). Ajustes → **Guardar copia** abre el menú de compartir (WhatsApp, Drive…) con un JSON; **Recuperar copia** lo restaura (sustituye lo que haya).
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
  sync/             Firebase: configuración, cola de envío, rutinas remotas
  dashboard/        el panel (dashboard.html): entrenos, rutinas, ejercicios, enlaces
  styles/           tokens de diseño y estilos
scripts/            importador, validador, capturas, iconos
tests/              Vitest + fake-indexeddb
firestore.rules     reglas de seguridad de Firestore (pégalas en la consola)
```

## Cambiar la foto o el vídeo de un ejercicio (desde el panel)
1. Una sola vez: crea una clave en github.com/settings/personal-access-tokens/new → *Only select repositories*: garguayoFit → *Contents: Read and write*. Pégala en el panel cuando te la pida (se guarda solo en ese navegador).
2. Panel → **Ejercicios** → **Cambiar foto o animación** en el ejercicio.
3. Elige qué cambiar (cómo se hace, o foto de la máquina), busca en la base libre o sube tu archivo (MP4/WEBM, o GIF/JPG/PNG/WEBP), y pulsa **Guardar y publicar**.
4. En 2-3 minutos está publicado; en los móviles sale "Hay una versión nueva".
