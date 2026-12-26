# Decisiones

Registro de decisiones tomadas en modo autónomo. Cada una: qué y por qué.

## Proceso
- **Sin entrevista de diseño.** La skill de diseño (impeccable) pide una entrevista inicial; el brief pide expresamente no preguntar, así que `PRODUCT.md` se ha escrito a partir del brief con los supuestos marcados.
- **Skills de diseño aplicadas:** `frontend-design`, `impeccable` (modo *Operate* + *craft floor*) y `emil:mobile-native` (base nativa en Android: sin destello al tocar, `100dvh`, `overscroll-behavior`, zonas seguras, `touch-action: manipulation`, hover solo con ratón).

## Stack
- **Vite 8 + React 19 + TypeScript 6.0.** TS 7 (el port nativo) ya es `latest`, pero `typescript-eslint` aún exige `<6.1`; se fija `~6.0.3` para tener lint con tipos.
- **Proyecto montado a mano** (sin `create-vite`) para controlar cada fichero.
- **Sin router.** La app cambia de pantalla con estado de React. "Cero navegación" no necesita URLs, y así se evita el problema del 404 de las SPA en GitHub Pages.
- **El contenido se empaqueta en el build**, no se guarda en IndexedDB. `content/*.json` se importa en tiempo de compilación; IndexedDB solo guarda perfil, ajustes y registros. Así, cambiar una rutina es publicar una versión nueva, y las migraciones de la base de datos quedan pequeñas.
- **Medios con `import.meta.glob`** sobre `content/media/**`: Vite los copia con hash y Workbox los precachea.
- **Iconos generados con el Chrome instalado** (`npm run icons`, Playwright con `channel: 'chrome'`), sin descargar navegadores.

## Identidad visual
- **Nombre:** *GarguayoFit* (lo eligió el autor). Antes se llamaba *Apunta*.
- **Logo:** las dos gatas de casa, semi-minimalistas, sobre grafito `#1B1C20`: detrás la gris (V blanca, ojos rasgados) y delante la tricolor (media cara negra, mancha naranja de la oreja a la mejilla, pelo largo en los carrillos, ojos redondos). La mitad negra cae sobre la gris para que no se pierda en el fondo oscuro. `public/icons/favicon.svg`, PNG con `npm run icons`.
- **Tema oscuro por defecto** (lo pidió el autor) y **claro** en Ajustes → Aspecto. El tema se fija en `<html data-theme>` con un script en `index.html` antes de pintar, para que no parpadee; la elección se guarda en `localStorage` de ese móvil.
- **Paleta 60-30-10** (lo pidió el autor, con el negro de base). Sustituye a la de azul noche + cobalto + verde + mostaza.
  | Parte | Oscuro | Claro | Uso |
  |---|---|---|---|
  | 60 % negro grafito | `#131417` | `#F1F1F3` | Fondo. No es negro puro: deja ver el borde de las tarjetas sin líneas |
  | 30 % gris pelaje | `#1E2024` / `#17181B` | `#FFFFFF` / `#E8E8EC` | Tarjetas y huecos de los números |
  | 10 % ojo de gata | `#D9D05E` | `#D2C84F` | Solo lo siguiente que hay que tocar ("Hecha", y "Siguiente" cuando el ejercicio está hecho), las series hechas y "sube de peso". Siempre con texto oscuro `#16160F` encima (12:1) |
  | Tinta | `#F3F2EE` / `#A8AAB0` | `#141518` / `#4A4D55` | Texto principal y secundario (15.6:1 y 7.4:1 sobre tarjeta) |
  El acento sale de los ojos de la gata del logo, así que la marca y la app son la misma cosa. Antes había cuatro colores con significado (azul, verde, mostaza, rojo); ahora es uno solo, y la regla es "amarillo = tócame o ya está hecho". El rojo de peligro sigue existiendo, pero solo aparece en avisos.
  - "Siguiente" y "Terminar" van en gris mientras queden series del ejercicio, y se encienden al completarlo. Así el acento siempre señala un único botón.
  - Los enlaces de texto en tema claro usan una versión oscura del acento (`#4D4810`), porque el amarillo no se lee sobre blanco.
  - El panel del PC usa la misma paleta.
- **Tipografía:** *Atkinson Hyperlegible Next* (variable, autoalojada con Fontsource). Diseñada por el Braille Institute para baja visión: distingue 1/l/I y 0/O, ideal para leer pesos de un vistazo. Una sola familia; cifras tabulares para que los números no bailen al pulsar + y −. Cuerpo a 20 px, mínimo 18 px, números a 44 px.
- **Formas:** radio según jerarquía (tarjeta 28, botón 20, hueco de número 16). Sombra suave con desplazamiento, sin halos.
- **Áreas táctiles:** 64 px por defecto, 80 px para el tic y Siguiente (el brief pide ≥ 56).
- **Iconos:** Lucide (trazo uniforme). Nunca emojis como iconos.
- **Movimiento:** dos momentos con firma: el tic se dibuja al marcar una serie, y al terminar la gata aparece con su tic y las mejoras entran una a una. El resto, retroalimentación de pulsación (100-160 ms) y deslizamiento lateral entre ejercicios. Respeta `prefers-reduced-motion`.
- **Lo memorable:** el bloque de la serie en curso, con números enormes en un hueco hundido y el tic a todo el ancho; y la pantalla final, con lo que has mejorado hoy.

## Datos
- **Qué día toca:** el siguiente al último entrenado, en bucle (A → B → A…), sin atarlo a días de la semana. Si un día no van, no se pierde nada. Se puede cambiar a mano en Ajustes.
- **Sesiones:** al abrir la app se continúa la sesión de hoy si existe. Una sesión a medias de otro día se cierra sola (si tiene algo hecho) o se descarta (si está vacía, y se repite ese día). Si hoy ya terminaron, se muestra "Entrenamiento hecho".
- **Las series se guardan al instante** en IndexedDB (cada +, −, tic). Si se cierra la app o se apaga el móvil, no se pierde nada.
- **Si la rutina cambia con una actualización**, las series que falten se crean al abrir; las de ejercicios quitados se quedan en el historial.
- **Migraciones:** lista `MIGRATIONS` en `src/db/schema.ts`, nunca se edita una versión publicada ni se borra una tabla. La v2 (añadir `doneAt` con relleno desde la hora de la sesión) existe y está probada como ejemplo real del patrón.
- **Peso de partida:** sin historial no hay peso. No me invento ninguno: arranca en `startWeight` si lo pones en la rutina, o en 0. Sin aviso de "primera vez" (lo quitó el autor por ocupar sitio); si marcan la serie con 0 kg en una máquina con peso, sigue saliendo la confirmación.
- **Validación de contenido** (`npm run check-content`) antes de cada build: ids, ejercicios que faltan, rangos de veces, ficheros de medios.
- **Claves del JSON en inglés** (`name`, `accessory`, `pulleyHeight`…), valores en español. Es lo habitual en código y lo explica el README.

## Pantalla de hoy
- **Una serie abierta cada vez.** La serie en curso se ve grande (peso, veces, tic); las hechas se pliegan (con el tic en el acento) con su resumen y un botón para desmarcar; las pendientes son una fila que se abre al tocarla. Al marcar una, se abre sola la siguiente.
- **Mantener pulsado + o − repite** (tras 0,45 s, cada 0,11 s), para no dar 16 toques de 0 a 40 kg. El valor cambia al apoyar el dedo. Vibración corta al pulsar (si el móvil lo permite).
- **Si cambias el peso en una serie, las siguientes sin marcar se ponen con ese peso** al marcarla. Es lo que haría cualquiera a mano.
- **Ejercicios sin peso** (`weightIncrement: 0`): solo se muestran las veces.
- **Lenguaje:** "veces" en lugar de repeticiones; "serie" se queda porque es la palabra que oirán en la sala.
- **"Atrás" de Android** cierra vídeo, historial y ajustes en vez de salir de la app (`history.pushState`).
- **Terminar con series sin marcar** pide confirmación en una hoja inferior (`<dialog>`), no un `confirm()` del navegador.
- **Datos de prueba visibles:** etiqueta "Rutina de ejemplo (datos de prueba)", nombres con "[Ejemplo]" y foto que dice "Foto de ejemplo".
- **Capturas automáticas:** `npm run shots` recorre la app con el Chrome instalado a 360×800 y 412×915 y guarda las imágenes en `docs/screenshots/`.

## Progresión (por la 2.ª serie)
- Función pura `planSets` en `src/logic/progression.ts`, con 13 tests.
- **Regla del autor:** sube el peso si la última vez la **2.ª serie** llegó a **10 veces o más**. No se mira la última serie a propósito: puede salir peor por cansancio. Con una sola serie, decide esa.
- El 10 se puede cambiar por ejercicio con `progressAt` en la rutina (o "Sube con" en el panel).
- Al subir: peso de la 2.ª serie + incremento de esa máquina, y todas las series vuelven al mínimo de veces. Aviso en el acento "Hoy sube a X kg" con el porqué ("La última vez hiciste N veces en la 2.ª serie").
- **Si no**, mismo peso que la última vez serie a serie y una vez más, sin pasar del máximo del rango (la serie que falte copia la última hecha). Ver "Hoy intenta una vez más".
- Si la 2.ª serie no se marcó, no se sube.
- La "última vez" es la sesión más reciente con alguna serie marcada de ese ejercicio, sea del día que sea (un ejercicio puede estar en varios días).
- Las series que crea la app ya nacen con el peso nuevo; si la subida es demasiado, se baja con − y la próxima vez se parte de lo marcado.

## Importador de ejercicios
Fuentes revisadas el 11/12/2026, leyendo sus páginas y ficheros de licencia:

| Fuente | ¿Sin API key? | Licencia de los datos | Licencia de los medios | Veredicto |
|---|---|---|---|---|
| **free-exercise-db** (yuhonas) | Sí: JSON estático en GitHub | **Unlicense** (dominio público), `LICENSE.md` | Sin licencia aparte; el repositorio entero se publica como dominio público | **Elegida** |
| ExerciseDB v1 gratis (AscendAPI) | Sí (`oss.exercisedb.dev/api/v1/exercises`) | No publicada. El código es AGPL-3.0, pero eso no cubre datos ni GIF | **No publicada**. Los GIF son de AscendAPI; no encontré permiso para redistribuirlos | Descartada para empaquetar sus GIF en la app |
| wger | No verificado (la web tiene un antibots) | "Creative Commons (see individual entries)", licencia por ejercicio | No verificada | Descartada por ahora: habría que guardar licencia y autor por ejercicio |

- **Por qué free-exercise-db:** es la única con licencia clara que permite copiar las imágenes dentro de la app sin condiciones. 880 ejercicios.
- **Su punto débil:** no trae GIF, sino 2 fotos (inicio y final del movimiento). El script **las une en un GIF animado de verdad** (`jpeg-js` + `gifenc`, JS puro, solo en desarrollo), con paleta común y 0,9 s por fotograma. Se reducen a 640 px de ancho y pesan unos 250 KB.
- **Uso:** `npm run add-exercise -- "seated cable rows"`. Busca por id exacto, nombre exacto o todas las palabras. Si hay varias coincidencias, no toca nada y lista los ids. Si el id ya existe, no duplica.
- **Nombre en español:** no hay traducción automática fiable sin un servicio externo, así que queda `"[Traducir] Seated Cable Rows"` (o el que pases con `--name`). El accesorio se deduce del nombre en inglés cuando es obvio (rope → Cuerda). El incremento por defecto es 2,5 kg (`--increment`).
- **Se guarda la procedencia** (`source`: base de datos, id, licencia y URL) y en la app se muestra el crédito "Animación: free-exercise-db (dominio público)", aunque la licencia no lo exige.
- **La foto de la máquina queda vacía**: debe ser la de vuestro gimnasio.
- El ejercicio de ejemplo "Polea baja" usa un GIF real importado así, para que veas el tipo `gif` funcionando.
- El visor también acepta `"frames": [...]` (varias imágenes que se alternan) por si algún día quieres usar fotos sueltas sin convertirlas.

## Copia, actualización e instalación
- **Copia de seguridad:** un JSON con ajustes, sesiones y series (`src/db/backup.ts`). **Guardar copia** abre el menú de compartir de Android (WhatsApp, Drive, Archivos…), lo más fácil para mandártela; si no se puede, la descarga. **Recuperar copia** pide confirmación y **sustituye** los datos (no mezcla: mezclar dos historiales crea duplicados difíciles de explicar). Acepta copias de esquemas anteriores (las adapta igual que la migración) y rechaza con un mensaje claro archivos ajenos o de una versión más nueva.
- **`navigator.storage.persist()`** al arrancar, para que Chrome no borre los datos si el móvil va justo de espacio.
- **Actualización:** `registerType: 'prompt'`. El service worker nuevo espera hasta que se pulsa **Actualizar** (nunca se recarga solo a mitad de una serie). Se buscan versiones nuevas al abrir, al volver a la app y cada hora. Probado de extremo a extremo en `npm run shots`: build 0.1.0 → build 0.1.1 → aviso → Actualizar → versión 0.1.1.
- **Instalación guiada:** el evento `beforeinstallprompt` se captura en el primer import de `main.tsx` para no perderlo. Con él aparece **Instalar app** (en la pantalla de elegir persona, en la de hoy, con "Ahora no", y siempre en Ajustes).
- **Navegador que no es Chrome** (p. ej. Mi Browser de Xiaomi, que es el que abre los enlaces por defecto en MIUI/HyperOS): tarjeta "Ábrela en Chrome" con un botón que usa un enlace `intent://…;package=com.android.chrome` para abrir la misma página directamente en Chrome, y otro para copiar el enlace. Detección por User-Agent Client Hints (marca "Google Chrome") y, si no hay, por User-Agent. Aquí sí hace falta saber el navegador; la regla de no "olfatear" el UA es para detectar pantallas táctiles.
- **Sin conexión:** fotos, GIF, fuentes y código van en el precache (límite subido a 30 MB por archivo para que Workbox no omita GIF grandes sin avisar). Los **vídeos** no van en el precache porque Workbox no responde a peticiones `Range` desde él y Chrome las usa para vídeo; la app los descarga al arrancar a la caché `apunta-videos`, que se sirve con soporte de `Range`. Probado: con la red cortada la app abre y carga las imágenes.
- `scroll-padding-bottom` en `html` para que lo enfocado nunca quede debajo de la barra inferior fija.

## Despliegue
- **GitHub Actions → GitHub Pages** (`.github/workflows/deploy.yml`): en cada push a `main` pasa lint y tests, compila y publica `dist/`.
- **Ruta base automática:** `/<nombre-del-repo>/`, o `/` si el repo es `usuario.github.io`. Manifest (`start_url`, `scope`) y service worker la siguen. Probado sirviendo el build bajo `/apunta/`: el service worker queda con ese ámbito y la app abre sin conexión.
- **Versión visible en Ajustes:** `versión del package.json + commit corto`, para saber qué tiene cada móvil.
- **Node 24 en CI** (LTS). En local se ha probado con Node 26.
- No hace falta `404.html`: la app no usa rutas.

## Enlaces personales
- Cada persona tiene su enlace: `…/#yoli` o, con sincronización, `…/#yoli.<código>`. Al abrirlo, el móvil queda con ese perfil sin pasar por "¿Quién va a entrenar?", y la dirección se limpia (para que al instalar no se guarde el código en el icono). Ids de perfil: `jaco` (padre), `yoli` (madre), `celia` (hermana).
- Cada uno instala la app en su móvil: los datos son de ese móvil, así que rutinas distintas el mismo día no se mezclan.

## Sincronización y panel (Firebase)
- **Por qué Firebase:** el autor quiere ver sus entrenos y editar rutinas desde su PC sin tocar código. Supabase (gratis) pausa el proyecto tras ~7 días sin actividad y alguna semana no irán; Firestore gratis no se pausa.
- **Local primero:** la app sigue guardándolo todo en IndexedDB. Sin red, o sin Firebase configurado, funciona exactamente igual que antes.
- **Recibir rutinas:** al abrir, la app descarga `plans/{perfil}` y `catalog/edits` con un tiempo límite de 2,5 s (si no llega, sigue con lo guardado). Lo descargado **se valida contra el catálogo empaquetado**: una rutina mal escrita se ignora y se mantiene la última buena; si no hay ninguna, se usa la empaquetada. Un error en el panel nunca deja la app inservible.
- **Enviar entrenos:** cola `outbox` (Dexie v3, con su test de migración). Se encola al marcar o desmarcar una serie y al terminar; se envía al abrir, al recuperar la red, al salir de la app y 1,5 s después de cada cambio. Cada entreno va a un documento con id estable (`perfil-inicio`), así que reenviar no duplica. Al migrar a v3 se encola todo el historial, para que el panel lo vea desde el primer día.
- **Firestore "lite"** y carga bajo demanda: Firebase y el panel van en ficheros `online-*` que **no** entran en la caché sin conexión (la app solo crece ~22 KB).
- **Seguridad** (`firestore.rules`): la configuración web es pública por diseño. Los móviles no inician sesión: escriben con el código de su enlace (128 bits aleatorios), solo para su perfil y con un id coherente; no pueden leer nada de nadie. El panel usa Google; el primero que entra **reclama** la administración y queda un candado (`meta/lock`), sin poner tu email en ningún fichero del repo (que puede ser público).
- **Privacidad:** los entrenos de la familia (fecha, ejercicio, peso, veces) se guardan en **tu** proyecto de Firebase, en la UE (`eur3`). Nada más: ni nombres reales ni ubicación.
- **Lo que el panel no puede hacer:** añadir ejercicios **con foto o vídeo nuevos**. Los medios siguen empaquetados en la app (Firebase Storage exige plan de pago). Para un ejercicio nuevo: `npm run add-exercise` + publicar; después ya se puede meter en rutinas desde el panel.
- **Panel** (`dashboard.html`, segunda entrada de Vite): Entrenos (resumen, evolución por ejercicio del peso de la 2.ª serie, lista con detalle), Rutinas (editor por persona, copiar a otra persona, validación antes de guardar), Ejercicios (nombre, accesorio, altura, incremento, nota) y Enlaces (generar, copiar, WhatsApp, borrar). El service worker de la app no intercepta `dashboard` (`navigateFallbackDenylist`).
- **Modo demo:** sin Firebase (o con `?demo`) el panel funciona con entrenos **inventados** y guardados solo en ese navegador, con un aviso fijo arriba. Sirve para probarlo y para las capturas.
- **Gráfico:** una línea por ejercicio (una sola serie, sin leyenda), marcadores de 8 px, rejilla tenue, tooltip con todas las series de ese día y navegación con flechas del teclado.

## Ajustes tras la revisión final
- **Al reabrir, la app vuelve al primer ejercicio con algo pendiente** (MIUI/HyperOS cierra las apps en segundo plano y no queremos que vuelvan al ejercicio 1).
- **Marcar una serie con 0 kg en una máquina con peso pide confirmación.** Es el despiste más probable la primera vez, y si se guarda estropea la progresión ("Hoy sube a 2,5 kg" en una máquina en la que mueven 30). El botón destacado es **Poner el peso**; tocar fuera o "atrás" también cierra sin marcar.
- **"kg" va en la etiqueta ("Peso en kg")** y no junto al número, para que "102,5" quepa entre los botones +/− a 360 px. Además, el número baja un poco de tamaño en pantallas estrechas.
- **Mantener pulsado se detiene al llegar al límite** aunque el botón desactivado no reciba el `pointerup`. En Chrome de escritorio ese fallo no se reproduce; es una defensa para el táctil real.
- **Los tests de datos usan un contenido fijo** (`tests/fixtures/content.ts`), no tu `content/`. Así, al quitar los ejemplos o dejar una rutina de un día, los tests no bloquean el despliegue. Comprobado: con una rutina de un solo día y ejercicios sin peso, los 45 tests pasan. Solo `tests/content.test.ts` valida tu contenido real.
- **Rama `main`**: el workflow publica desde `main` (git la había creado como `master`).
- El aviso de versión nueva se monta una sola vez (antes había dos registros del service worker).

## Pantalla final: lo que has mejorado hoy
- Cada ejercicio se compara con **la última vez que se hizo ese ejercicio** (no con la última sesión a secas), contando solo las series marcadas. Lógica pura en `src/logic/wins.ts`, con tests.
- Qué cuenta como mejora, en este orden: más peso máximo que la última vez → "De 30 a 32,5 kg"; con el mismo peso máximo, más veces con ese peso → "2 veces más con 25 kg"; sin peso, más veces en total. Además, si la 2.ª serie de hoy ya cumple la regla de subida, se avisa: "La próxima vez sube a X kg".
- Una fila por ejercicio. Los ejercicios nuevos sin subida se resumen en una sola fila ("Un ejercicio nuevo"), para no llenar la lista.
- Arriba: series, veces y kilos movidos (peso × veces). La diferencia de kilos con la última vez solo suma los ejercicios que se pueden comparar, para que un ejercicio nuevo no la infle.
- La frase de ánimo depende de cómo ha ido (primer entreno, día de récords, vas a más, listo para subir, entreno cumplido). Se elige con la hora de inicio de la sesión como semilla: no cambia al reabrir la pantalla, pero varía entre días. Lenguaje llano, sin jerga y sin culpa en los días sin mejora ("Mantener también es avanzar").

## Peso escrito a mano y la última vez junto a la serie
- **Tocar el número** (peso o veces) abre el teclado numérico del móvil para escribirlo: 100 kg o un peso que no es múltiplo del incremento sin pulsar + veinte veces. Acepta coma o punto; si lo escrito no vale o se sale de rango, se queda el valor anterior. Los +/− siguen para retocar. Lo pidió el autor.
- **La última vez, dentro de la serie en curso:** "La última vez, hace 7 días: 30 kg, 10 veces", de esa misma serie, encima del peso de hoy. Así se compara de un vistazo sin entrar al historial, que sigue en su enlace para ver más atrás.
- **Texto de objetivo según las veces marcadas** (lo pidió el autor): con 10 o más veces dice "10 o más veces: la próxima vez sube el peso", en el color del acento; por debajo, "Objetivo: llegar a 10 veces para subir el peso". El 10 es el `progressAt` del ejercicio en la rutina. En ejercicios sin peso se mantiene "entre X e Y veces".

## Pantalla de inicio
- Lo pidió el autor y cambia el "cero navegación" del plan original por un toque más. Al abrir la app sale **Inicio**: saludo, qué día toca con sus ejercicios (series y rango de veces), cuándo fue el último entreno, qué ejercicios suben hoy de peso y un botón enorme **Empezar**.
- Solo sale mientras el entreno de hoy no tenga ninguna serie marcada. Si ya se empezó (o Android cerró la app a mitad), se entra directo al ejercicio pendiente, como antes. Al cambiar de día desde Ajustes o al "entrenar otra vez hoy" también se entra directo.
- "Hoy prefiero hacer otro día" abre Ajustes, donde ya estaba el selector de día.

## Cambiar foto o animación desde el panel
- Lo pidió el autor: corregir medios sin tener que pedírmelo. En Ejercicios → «Cambiar foto o animación»: buscar en free-exercise-db (el GIF se monta en el navegador con la misma función que el importador) o subir un vídeo/imagen propio, y «Guardar y publicar».
- **Cómo publica:** un commit en `main` por la API de GitHub (blobs → árbol → commit → mover la rama sin forzar) con `content/exercises.json` actualizado, el archivo nuevo y el borrado del que ya no use ningún ejercicio. El workflow de siempre despliega en 2-3 minutos y los móviles ven "Hay una versión nueva" (obligatoria). Los medios siguen dentro de la app: funcionan sin conexión.
- **Por qué no Firebase Storage:** es de pago en el plan actual, y además los archivos dejarían de ir dentro de la app.
- **La clave:** fine-grained token de GitHub limitado al repositorio garguayoFit con "Contents: Read and write". El autor la pega en el panel y se guarda solo en el `localStorage` de ese navegador; no va en el código ni en Firebase. Para revocarla, GitHub → Settings → Developer settings → Fine-grained tokens.
- Nombres de archivo con sufijo de tiempo (`curl-bayesian-m3x9.mp4`) para que el móvil no siga mostrando uno viejo de la caché.
- Límite de 90 MB por archivo (la API de GitHub corta en 100 MB) y aviso a partir de 25 MB, porque cada móvil descarga el vídeo entero.
- Si el ejercicio no tiene foto de la máquina y su medio es un vídeo propio, la tarjeta enseña ese vídeo en bucle y sin sonido.

## Hoy intenta una vez más
- Lo pidió el autor: si la última vez la serie 1 fue 60×7, hoy se propone 60×8 y se dice junto a la serie ("La última vez 60 kg × 7 / Hoy intenta 60 kg × 8"), sin tener que ir al historial.
- Regla: mismo peso que la última vez y una vez más, serie a serie, sin pasar del máximo del rango (si ya se llegó, se repite: "Hoy, igual o más"). Si toca subir de peso, la propuesta es el peso nuevo con el mínimo de veces ("Hoy sube el peso").
- Las veces vienen ya puestas con la propuesta (8), no con lo de la última vez (7): si se consigue, es un solo toque en "Hecha"; si no, se baja con −.

## Botón "Ver cómo se hace"
- Solo aparece si la tarjeta enseña la foto de la máquina. Si no hay foto, la tarjeta ya enseña la animación o el vídeo, y el botón abría lo mismo en negro ocupando sitio (lo señaló el autor). Cuando haya foto de la máquina y vídeo propio, vuelve a salir.

## Descartar el entreno de hoy
- Lo pidió el autor: papelera arriba a la izquierda en el entreno, con confirmación ("Seguir entrenando" destacado, "Descartar entreno" debajo). Borra lo apuntado hoy y vuelve a la pantalla de inicio; lo de días anteriores no se toca.
- Se queda la misma sesión con las series como al empezar (con la propuesta de la última vez) y se reenvía al dashboard: como ya no tiene nada marcado, el dashboard la oculta. Los móviles no pueden borrar en Firestore (solo escribir), así no hace falta abrir ese permiso.
- No se puede deshacer, y se avisa en la confirmación.

## Sin pantallas sin salida
- "Cambiar de persona" (Ajustes) abre la elección encima, con "Volver" y con el botón atrás de Android; la persona de ahora sale marcada ("Ahora"). Antes borraba el perfil al entrar y dejaba en una pantalla sin vuelta atrás (lo señaló el autor). Solo cambia si se toca otro nombre.
- Repaso del resto: Ajustes, Historial y "Cómo se hace" tienen "Volver"/"Cerrar" y atrás de Android; Inicio, Entreno y Hecho tienen Ajustes (y el entreno, la papelera). La elección de la primera vez es la única sin "Volver", porque no hay a dónde volver.
- **Pruebas visible en «Cambiar de persona» (provisional):** al elegir otra persona desde Ajustes no había forma de volver a Pruebas sin el enlace. Ahora los perfiles ocultos salen en esa lista (no en la primera elección). Antes de dar la app a la familia, decidir si se quita.

## Casos raros del entreno (blindaje)

- **«Repes» en vez de «veces»** en todos los textos (lo pidió el autor: es la palabra que usan).
- **Terminar sin marcar nada** no cuenta como entreno: sale «No has marcado ninguna serie» con «Seguir entrenando» de botón principal y «Salir sin guardar». Antes se guardaba un entreno vacío, se felicitaba y al día siguiente se saltaba ese día de la rutina.
- **Terminar sin querer:** en la pantalla final, «Me faltó algo: volver al entreno» reabre el mismo entreno con lo marcado.
- **Saltarse ejercicios o hacer menos series:** se puede (Siguiente y Terminar siempre funcionan, con aviso de las series sin marcar). Lo no hecho no cuenta: la próxima vez propone lo de la última vez que sí se hizo; una serie no hecha copia la última hecha.
- **La 2.ª serie hecha decide** (lo decidió el autor): si se saltan la 2.ª, decide la siguiente que hagan. Con una sola serie hecha, no sube.
- **Pasar de medianoche:** un entreno empezado hace menos de 5 h sigue abierto.
- **Llega una rutina nueva del panel a mitad de entreno:** si tiene el mismo día, se sigue con el mismo entreno (antes se cerraba y saltaba a «Hecho»). Y al guardar por primera vez la rutina de alguien desde el panel, sigue por el día que le tocaba en vez de volver al primero.
- **La rutina baja de series a mitad de entreno:** la serie que sobra no se ve (salvo que ya estuviera hecha).
- **Mismo ejercicio dos veces en un día:** no se admite (compartirían las series). Pon más series en uno.
- **Avisos en el panel (no impiden guardar):** mínimo del rango ≥ «sube con» (subiría cada semana solo con marcar lo propuesto) o máximo < «sube con» (nunca subiría). Las rutinas de ejemplo con [10, 12] pasan a [8, 12] por eso.
- **Día sin ejercicios** (no debería pasar, el contenido se valida): mensaje en vez de pantalla en blanco.
- **Tras un descanso** (lo decidió el autor): si hace 30 días o más que no se hace un ejercicio, se propone lo mismo que la última vez, sin subir ni pedir una repe más. Junto a la serie pone «Tras el descanso, lo mismo».
- **Series de más** (lo pidió el autor): con todas las series del ejercicio hechas sale «Hacer otra serie» (copia el peso y las repes de la última, hasta 10). Una serie de más sin hacer se puede quitar; las de la rutina no. Cuentan para el historial y la pantalla final, pero no cambian qué serie decide ni pasan a la siguiente vez.
- **El ejercicio en pantalla se queda fijo al abrir el entreno:** antes, al completar las series de un ejercicio, saltaba solo al siguiente (no era a propósito). Ahora se pasa con Siguiente, que se enciende en amarillo.

## Panel del PC: ver cómo va cada uno (19/12)

- **Panel como app en vez de un programa aparte.** Es la misma web, con su propio manifiesto (`public/panel.webmanifest`, «GarguayoFit Panel»), así que Chrome o Edge lo instalan como app de escritorio y se actualiza solo al publicar. Hacer una app nativa (Electron, Tauri) sería otro proyecto que mantener para lo mismo. Además, un acceso directo en el escritorio que abre `chrome --app=…/dashboard.html` en su propia ventana. El manifiesto de la app del móvil se quita del panel al compilar para que Chrome no los mezcle.
- **Pestañas nuevas.** «Resumen» (tarjeta por persona, actividad de 12 semanas, récords recientes, para revisar) y «Por ejercicio» (los tres a la vez en un ejercicio). «Entrenos» pasa a «Por persona» y «Ejercicios» a «Catálogo». `#ejercicios` sigue funcionando.
- **Por ejercicio en tabla, no en tarjetas.** Con cuatro personas, las tarjetas partían los números en dos líneas. Una fila por persona se compara de un vistazo.
- **Colores por persona** comprobados con el validador de paletas (daltonismo, contraste y separación, sobre el gris del panel): Jaco azul `#338ced`, Yoli naranja `#e76624`, Celia verde `#00a888`, Pruebas gris. El amarillo de la marca sigue reservado para «tócame» y para «sube de peso».
- **Qué es un récord:** más peso que nunca en el ejercicio. Primero contaba también «mismo peso, más repes», pero con la doble progresión casi cada entreno era un récord (47 en un mes en la demo) y el número no decía nada. La «mejor serie» sí cuenta las repes. La primera vez no cuenta.
- **«Para revisar»:** más de 7 días sin ir, o 4 entrenos seguidos o más con el mismo peso en la serie que decide. Son avisos, no errores: puede ser normal.
- **«La próxima vez»** se calcula con la misma regla que la app (`planSets`), así que lo que ves en el panel es lo que les va a salir.
- **Cuándo se actualiza:** al volver a la ventana si los datos tienen más de 10 minutos, y con el botón. Primero era cada 2 minutos, pero cada recarga lee todos los entrenos (Firestore lite no tiene escuchas en vivo) y con unos cientos de entrenos y el panel abierto toda la tarde se agotarían las 50.000 lecturas diarias gratis. La versión completa de Firestore con escuchas en vivo pesa bastante más y no compensa para mirarlo un par de veces al día.
- **«La próxima vez» usa la posición real de cada serie**, igual que la app, y un test lo compara con la regla de la app (serie saltada, serie de más, solo la 1.ª, 2.ª con 10).
- **CSV** con «;» y coma decimal, para que Excel en español lo abra bien con doble clic.
- **Demo realista:** 10 semanas con la PPL de verdad, cada persona con sus costumbres (Jaco se atasca en el jalón y tiene unas vacaciones). Sigue avisando de que es inventado.

## Pantalla final: repes de más, serie a serie (19/12)

- La prueba de punta a punta pilló que si la última vez hicieron 2 series y hoy 3 y una de más, decía «20 repes más». Ahora compara serie a serie (1.ª con 1.ª, 2.ª con 2.ª…), y en ese caso dice «2 repes más».


- **Músculos por ejercicio (19/12).** Lista cerrada que eligió el autor: pecho, hombro anterior/medio/posterior, dorsales, espalda alta, glúteo, cuádriceps, femoral, gemelos, bíceps, tríceps, antebrazo, lumbar y abdominales (`src/logic/muscles.ts`). Sin distinguir principal y secundario: para «series por músculo» un ejercicio cuenta entero en cada músculo marcado, así que conviene marcar solo los que trabajan de verdad. Los de la base libre se traducen solos; como esa base no separa las cabezas del hombro, se deducen del nombre (lateral → medio, reverse/rear → posterior, el resto → anterior). Se editan desde el panel al momento (van con las demás ediciones en Firebase).
- **Ejercicios nuevos desde el panel = commit en GitHub**, igual que las animaciones: el ejercicio necesita estar en `exercises.json` empaquetado para que la app lo acepte en una rutina (las rutinas remotas se validan contra el catálogo empaquetado), y así la animación viaja dentro de la app y funciona sin conexión. Por eso hay que esperar a que se publique y recargar el panel antes de ponerlo en una rutina.
- **Editor de rutinas por pestañas de día** y buscador con miniaturas y filtro por músculo en vez del desplegable con todos los nombres. Los ejercicios de ejemplo se esconden en el buscador y en el catálogo salvo que marques «Ver los de ejemplo».
- **Prensa horizontal (22/12).** La base libre solo tiene la prensa inclinada, así que la animación sale de un vídeo de los CDC de EE. UU. en Wikimedia Commons («Muscle Strengthening at the Gym - Seated Leg Press», dominio público). He cortado una repetición, sin sonido, en bucle de ida y vuelta (8 s, 73 KB) en `content/media/videos/prensa-piernas.mp4`.

## Cambiar el entreno en el gimnasio (solo para ese día)
- En la tarjeta de cada ejercicio hay «Hacer otro en su lugar» (si aún no tiene series marcadas), «Añadir otro ejercicio» y, en los añadidos sin marcar, «Quitar este de hoy». Se elige de una lista con foto y botones grandes por músculo; el buscador es opcional.
- El cambio vale solo para ese entreno (`SessionRow.exercises`, sin migración: campo no indexado). La rutina no cambia. Al descartar el entreno se vuelve a la lista de la rutina.
- Series y repes de un ejercicio que no está en ese día: las que tenga en otro día de su rutina; si no está en ninguno, 3 × 6-10 (lo pidió el autor el 23/12; también al añadir un ejercicio en el editor de rutinas). Ese mismo día los 17 de la PPL pasaron también de 8-12 a 6-10. La progresión sale de su historial, igual que siempre.
- A Firebase no se manda nada nuevo (las reglas limitan los campos de la sesión): el panel deduce los cambios comparando las series hechas con ese día de su rutina actual. Por eso solo cuentan los entrenos posteriores a la última vez que guardaste su rutina, y de los últimos 30 días.
- En el panel (Resumen → «Cambios en el gimnasio») decides: «Pasar a su rutina» (en lugar del que se saltó ese día, o al final del día) o «Ignorar» (se recuerda en ese navegador).

- **Actualización obligatoria (23/12, lo pidió el autor):** cuando hay versión nueva descargada, `UpdateGate` sustituye a la app por una pantalla con un solo botón. Sin conexión no aparece salvo que ya estuviera descargada, no pierde el entreno (cada cambio va directo a IndexedDB) y, si el cambio de versión no recarga solo en 5 s, se recarga a mano.
- **Catálogo ampliado (23/12):** 26 ejercicios más de free-exercise-db, para que en el entreno haya con qué cambiar o añadir. No están en ninguna rutina. Nombres, músculos y accesorios puestos a mano y animaciones revisadas una a una. En los de dos mancuernas se apunta el peso de una. La extensión lumbar va sin peso.
- **Dos animaciones corregidas (26/12, lo pidió el autor):** el curl en máquina pasa a ser el de predicador (brazos apoyados delante). El jalón divergente es en máquina de discos, de cara a ella; no hay ninguna libre así (free-exercise-db, Commons y wger la tienen a la espalda o con cables), así que está dibujada con `npx tsx scripts/draw-jalon.ts`. La foto del fabricante no se usa por derechos.

## Andar en cinta (26/12)
- **Un tipo de ejercicio nuevo, `"kind": "cardio"`**, en vez de forzar los minutos en el peso o las repes: así no ensucia kilos movidos, récords ni gráficas. Cada tramo guarda `minutes`, `speed` (km/h) e `incline` (%) en la misma tabla de series, con peso y repes a 0.
- **Sin migración y sin tocar las reglas de Firestore:** son campos opcionales sin índice dentro de cada serie, y las reglas publicadas solo limitan los campos de la sesión. Firestore rechaza el entreno entero si una clave va `undefined`, así que esas claves solo existen en el cardio (hay un test).
- **Sin progresión automática:** la próxima vez propone lo mismo que la última. Subir velocidad, inclinación o minutos es una decisión distinta para cada persona (QUESTIONS 12).
- **Un tramo por defecto**, y «Añadir otro tramo» por si cambian de velocidad o inclinación a mitad.
- **Límites:** 1-240 min, 0,5-25 km/h y 0-30 %. Los + y − suman 1 min, 0,1 km/h y 0,5 %; para cambios grandes se toca el número y se escribe.
- **Sin músculos:** si contara en «Series por músculo», falsearía las series de pierna. Se encuentra con el filtro «Cardio».
- Animación de free-exercise-db (`Walking_Treadmill`, dominio público).
- **Números escritos fuera de los límites** (26/12): no se guardan y la etiqueta avisa («Velocidad: entre 0,5 y 25 km/h»). No se recorta al máximo: 55 por 5,5 acabaría en 25. Si el aviso salta al tocar «Hecho», ese toque no marca la serie.
- **Tocar + con el teclado abierto** suma sobre lo que se está escribiendo (antes se perdía el toque). Vale también para peso y repes.
- **Tramos de cinta:** marcar uno no copia sus valores a los siguientes, porque suelen ser distintos; un tramo de más sale como ese mismo tramo la vez anterior.
- **El teclado no tapa el número** (26/12, `src/keyboard.ts`): al escribir, el campo sube al tercio de arriba y se esconde la barra de abajo. No depende de que el móvil encoja la página al abrir el teclado. Se comprueba con `npm run keyboard`, que imita el teclado de dos formas.

## Revisión con 8 agentes (26/12)
- **Doble toque** (`src/taps.ts`): se ignora un segundo toque a menos de 450 ms, en el mismo sitio y sobre otro botón. Antes, tocar dos veces «Cambiar de persona» cambiaba de persona sin avisar. + y − no pasan por ahí.
- **El peso solo se copia a las series siguientes si se ha cambiado.** Si no, cada una conserva su propuesta: quien usa pesos distintos por serie los perdía al marcar la primera. Las puestas a mano tampoco se tocan.
- **Un mes de descanso** se cuenta en días de calendario, igual que el «hace N días» que se ve en pantalla.
- **Pasada la medianoche**, las 5 h cuentan desde la última serie hecha, no desde que se abrió la app. Terminar a las 00:06 ya no gasta el entreno de esa tarde.
- **Cambiar de día en Ajustes** con series hechas pregunta antes; tocar el día en el que ya estás no hace nada.
- **«Abrir en Chrome» y «Copiar el enlace»** llevan la persona y su código (antes se perdían y sus entrenos no llegaban al panel). La tarjeta sale también en el inicio.
- **Código de enlace nuevo:** se vuelven a enviar los entrenos de esa persona, por si el anterior estaba borrado. Recuperar una copia no cambia el código que ya tenga el móvil.
- **La actualización obligatoria espera** a que se termine de escribir un número.
- **Si el móvil no puede guardar**, sale un aviso con «Volver a intentarlo» en vez de botones que no hacen nada.
- **Panel:** lo guardado se ve al momento y los cambios sin guardar no se pierden al cambiar de pestaña. Al publicar se lee y se escribe sobre el mismo commit, así que no puede borrar lo que publicó otra ventana. La demo ya no puede publicar.
- **Se dejan como estaban:** al quitar una serie ya enviada sin conexión y cambiar de día justo después, el panel puede seguir viéndola hecha; y si quitas desde el panel un ejercicio mientras entrenan, la pantalla puede saltar al de al lado; «Cambiar de persona» → «Volver» a mitad de entreno vuelve al primer ejercicio con algo pendiente; en el editor de rutinas, con el panel a ancho de móvil, los números no llevan título; y el teclado con el móvil tumbado o con la letra al 160 %.
- **Pruebas:** `npm run e2e` incluye estos casos y `npm run panel` recorre el panel en modo demo.
