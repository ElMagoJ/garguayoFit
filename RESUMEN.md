# Resumen de la noche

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
- **Regla de progresión** (`src/logic/progression.ts`): solo sube si se hicieron todas las series previstas, con el mismo peso y al tope del rango. Si prefieres otra regla (p. ej. permitir subir con una serie a 1 vez del tope), es una función pura con sus tests.
- **Rotación de días** (siguiente al último hecho, sin calendario). Si quieres días fijos de la semana, se cambia en `src/logic/schedule.ts`.
- **Copiar peso a las series siguientes:** al marcar una serie, las siguientes sin marcar se ponen con su peso. Me pareció lo natural.
- **Copias:** restaurar sustituye todo, no mezcla.
- La paleta y la tipografía están justificadas en DECISIONS.md → "Identidad visual". Lo único llamativo es el aviso en mostaza de subida de peso.

## Pendiente / ideas fuera del alcance de esta noche
- Un "modo para ti" que lea las copias JSON que te manden y te enseñe su evolución (está fuera del alcance: no hay sincronización).
- Botón de compartir la copia a un contacto fijo (necesitaría saber cuál).
- wger como segunda fuente del importador (licencia por ejercicio, habría que guardar autor y licencia de cada uno).
