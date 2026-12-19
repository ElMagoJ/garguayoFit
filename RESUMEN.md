# Resumen

## Ronda 3 (noche del 19/12): panel del PC y repaso del flujo

### Hecho
- **Panel como app en el PC:** acceso **GarguayoFit Panel** en el escritorio (abre el panel en su propia ventana de Chrome), y botón **Instalar en el PC** en Chrome/Edge.
- **Resumen:** cómo va cada uno, quién está yendo (12 semanas), récords recientes, «Para revisar» y CSV con todos los entrenos.
- **Por ejercicio:** eliges un ejercicio y ves a los tres a la vez (mejor serie, último entreno, cambio en 30 días, qué les propondrá la app la próxima vez), con gráfica comparada e historial.
- Se recarga al volver a la ventana si han pasado 10 minutos (para no gastar la cuota gratis de Firebase), las pestañas van en la URL (Atrás funciona y se pueden guardar en marcadores) y la demo es realista con la PPL de verdad.
- «La próxima vez» del panel usa la misma regla que la app, con la posición real de cada serie, y hay un test que los compara.
- **Arreglado:** la pantalla final contaba de más las repes cuando cambiaba el número de series. Ahora compara serie a serie.

### Verificado
- 146 tests, incluida una simulación de 12 semanas con despistes, con 5 semillas.
- `npm run e2e`: Chrome real con reloj falso. Prueba la rotación de días, salir sin marcar, descartar, pasar de medianoche, la subida por la 2.ª serie, la serie saltada, la serie de más (añadir y quitar), «sin 2.ª serie no sube», tras un mes y «Cambiar de persona → Volver». Todo bien.
- Capturas del móvil, build, lint y tipos limpios. Publicado y comprobado en la web (panel y app).
- Chrome da el panel por instalable: el manifiesto no tiene errores.

### No verificado
- El panel con tus datos reales tras entrar con Google en la ventana nueva de Chrome (yo solo puedo ver la demo).
- La instalación de verdad en tu PC: hay que pulsar el botón de Chrome.

### Lo que te toca
- Abrir **GarguayoFit Panel** del escritorio y entrar con Google una vez.
- Las rutinas de verdad y responder a [QUESTIONS.md](QUESTIONS.md) (puntos 6, 7 y 8).

## Ronda 2 (12/12): lo que pediste al volver
| Commit | Qué |
|---|---|
| `d54d1ae` | **GarguayoFit**; perfiles **Jaco (padre), Yoli (madre), Celia (hermana)**; **enlaces personales** `…/#yoli` que entran directos sin elegir persona; **PPL de prueba** (Empuje / Tirón / Pierna, ejercicios `ejemplo-*`); **sube de peso si la 2.ª serie llega a 10 veces** (configurable por ejercicio con `progressAt`) |
| `7fee217` | **Logo de la gata** (icono, favicon y *maskable*); **modo oscuro por defecto** con interruptor a claro en Ajustes → Aspecto |
| `953583d` | **Firebase**: los móviles reciben la rutina que edites y envían sus entrenos (cola sin conexión); **panel** `dashboard.html` con entrenos, evolución, editor de rutinas y ejercicios y enlaces; `firestore.rules`; modo demo |
| (este) | Documentación al día |

### Verificado en esta ronda
- Build, lint y `tsc` limpios. **84 tests** (antes 45): progresión por la 2.ª serie (13), enlaces, migración v2 → v3, cola de envío (sin red, cambios durante el envío, desmarcar), rutina remota (válida, rota → se queda la última buena, borrada → empaquetada, sin red), rutina que cambia a mitad de entreno o pierde el día que tocaba, lógica del panel.
- Un test destapó un fallo real que ya está arreglado: desmarcar la única serie hecha no llegaba al panel.
- Capturas de la app otra vez a 360 y 412 (oscuro, claro y enlace `#celia`). Actualización y modo sin conexión siguen funcionando.
- Panel en modo demo, revisado con capturas a 1366 px y 412 px (`docs/screenshots/dashboard/`): sin errores en consola ni desbordes.
- Firebase y el panel no entran en la caché sin conexión de los móviles. Comprobado en `sw.js` **con y sin** configuración de Firebase: con configuración, el empaquetador metía Firebase en el fichero de React y la app no habría abierto sin conexión. Ya está arreglado: Firebase va en ficheros propios y los móviles solo descargan Firestore (39 KB comprimidos), nunca el inicio de sesión.
- **Cobertura mala al abrir:** compilando con una configuración falsa y con Firebase bloqueado sin responder, la pantalla de hoy aparece en unos 3 s.
- Envíos rechazados por el servidor (código borrado, otra persona en un móvil compartido) se descartan sin bloquear la cola; si el problema es la red, se reintenta.

### No verificado en esta ronda
- **Firebase real (12/12):** probado de punta a punta en local: enlace de prueba de Celia → serie marcada → la cola se vació → el panel mostró "Celia · Hoy · 1 entreno". Después borré el entreno y el enlace de prueba. Falta probarlo desde un móvil con la app publicada.
- **Las reglas de `firestore.rules` no están probadas:** el emulador de Firestore necesita Java y en este PC no hay. Si instalas un JDK (p. ej. Temurin 21), se pueden probar con `@firebase/rules-unit-testing`.
- El inicio de sesión con Google del panel (popup) y el flujo "Ser el administrador".

### Lo que tienes que hacer tú (ronda 2)
1. ~~Crear el proyecto de Firebase~~ Hecho. Al publicar, añadir el dominio `<tu-usuario>.github.io` en Authentication → Dominios autorizados.
2. `npm run panel` → entrar → **Ser el administrador** (antes de publicar la web).
3. Decidir lo de [QUESTIONS.md](QUESTIONS.md) (repo y si es público) y publicar.
4. Panel → Enlaces → mandar a cada uno el suyo.
5. Cambiar el PPL de prueba por el real: desde el panel (Rutinas) si los ejercicios ya existen; si no, importador o JSON.

---

# Ronda 1 (noche del 11/12)

## Hecho (un commit por fase)
| Fase | Qué |
|---|---|
| 1 | Vite + React + TS + vite-plugin-pwa, iconos, identidad visual (tokens en `src/styles/global.css`) |
| 2 | `content/` con 3 ejercicios y 1 rutina **de prueba**, validador, Dexie con migraciones v1 → v2 |
| 3 | Elegir persona (una sola vez), entrenamiento de hoy: tarjeta por ejercicio, series con +/− enormes (mantener pulsado repite) y tic, Anterior/Siguiente, vídeo/GIF, ajustes, pantalla de "hecho" |
| 4 | Doble progresión con aviso "Hoy sube a X kg" |
| 5 | Historial por ejercicio (fecha, peso, veces) |
| 6 | `npm run add-exercise` contra free-exercise-db (dominio público): baja los fotogramas, crea el GIF y añade el ejercicio |
| 7 | Copia de seguridad JSON (compartir/descargar y restaurar), aviso "Hay una versión nueva" con Actualizar, Instalar app, aviso "Ábrela en Chrome" |
| 8 | Workflow de GitHub Pages (lint + tests + build + deploy) |

## Verificado
- `npm run build`, `npm run lint` y `tsc` sin errores ni avisos.
- **45 tests** (Vitest): progresión (12 casos), migración v1 → v2 con datos reales, sesiones y rotación de días, historial, copia de seguridad (ida y vuelta, copias antiguas, archivos inválidos), importador (fetch simulado y GIF real), validación del contenido.
- **Capturas revisadas** a 360×800 y 412×915 (`docs/screenshots/`) con el build de producción en Chrome. Corregí lo que se veía mal: el botón Siguiente se salía a 360 px, la foto ocupaba demasiado, había dos etiquetas de prueba, botones partidos en dos líneas y el aviso de subida quedaba demasiado abajo.
- **De extremo a extremo con Chrome:** actualización 0.1.0 → 0.1.1 con el aviso y el botón; la app abre sin conexión con sus imágenes; funciona bajo la subruta `/apunta/` como en Pages.
- Importador probado de verdad contra la red ("seated cable rows" → GIF de 392 KB, que usa el ejercicio de ejemplo de remo).
- Detector de la skill de diseño (impeccable): sin hallazgos.
- En el flujo de capturas también se comprueba: que al recargar a mitad sigue en el ejercicio pendiente, que mantener pulsado − hasta el mínimo no deja la repetición enganchada, que "102,5" cabe a 360 px, y que ninguna pantalla desborda en horizontal.
- Los tests no dependen de tu `content/`: con una rutina de un día y ejercicios sin peso siguen pasando, así que tus cambios de contenido no bloquean el despliegue.

## No verificado (necesita un móvil de verdad)
- **El diálogo real de instalación de Chrome.** En modo automatizado Chrome no lanza `beforeinstallprompt`, así que lo simulé. Hay que probar en un Xiaomi que aparezca "Instalar app" y que el icono quede bien (es *maskable*).
- **El botón "Abrir en Chrome"** (enlace `intent://`) desde Mi Browser.
- **La sensación táctil**: mantener pulsado +/−, vibración, botón atrás de Android, zonas seguras con la barra de gestos. La emulación de escritorio no reproduce esto.
- **Compartir la copia** por WhatsApp/Drive (`navigator.share` con archivo) y recuperarla desde el selector de archivos de Android.
- **Vídeos sin conexión**: el mecanismo está (caché con soporte de Range), pero no hay ningún vídeo real con el que probarlo.
- **Que mantener pulsado se pare en el límite con el dedo.** El arreglo está puesto, pero el fallo no se reproduce en Chrome de escritorio, así que la prueba pasa también sin él.
- En la captura `15-aviso-peso-cero` la hoja aparece cortada abajo. Lo he medido: la emulación tenía la página ampliada al 103 % (los clics rápidos en + cuentan como doble toque en modo emulado). Sin esa ampliación la hoja cabe entera; en el móvil, `touch-action: manipulation` impide ese zoom.

## Aviso sobre el historial de commits
El commit de la **fase 3 (`a086f0e`) no pasa `tsc`**: tiene una variable sin usar, que se arregló en la fase 4. Si vuelves a ese punto para compilar, usa la fase 4 o posterior. El resto de fases compilan.

## Lo que tienes que hacer tú
1. **Contenido real:** sustituir los ejercicios `ejemplo-*` y la rutina `ejemplo` por los de verdad, con fotos de sus máquinas y, cuando los grabes, los vídeos. No me he inventado ni ejercicios ni pesos.
2. Responder a [QUESTIONS.md](QUESTIONS.md): nombres de los perfiles, nombre del repo y activar Pages.
3. Crear el repo, hacer push y activar Pages (Settings → Pages → GitHub Actions). No hay remoto configurado y no he subido nada.
4. Probar en un móvil los puntos de "No verificado".

## Qué revisar con calma
- **Regla de progresión** (`src/logic/progression.ts`): ya es la tuya (2.ª serie ≥ 10). Ojo: si en un ejercicio el rango es [12, 15], con 10 en la 2.ª serie ya sube; para esos pon "Sube con" en el panel.
- **Rotación de días** (siguiente al último hecho, sin calendario). Si quieres días fijos de la semana, se cambia en `src/logic/schedule.ts`.
- **Copiar peso a las series siguientes:** al marcar una serie, las siguientes sin marcar se ponen con su peso. Me pareció lo natural.
- **Copias:** restaurar sustituye todo, no mezcla.
- La paleta y la tipografía están justificadas en DECISIONS.md → "Identidad visual". Regla 60-30-10: negro grafito, gris y un solo acento amarillo (los ojos de la gata) para lo que hay que tocar, lo hecho y la subida de peso.

## Pendiente / ideas fuera del alcance de esta noche
- Botón de compartir la copia a un contacto fijo (necesitaría saber cuál).
- wger como segunda fuente del importador (licencia por ejercicio, habría que guardar autor y licencia de cada uno).
