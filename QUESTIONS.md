# Preguntas para ti

Dudas que solo puedes resolver tú. Mientras tanto he tomado la opción indicada.

1. ~~Nombres de los perfiles~~ → resuelto: Jaco (padre), Yoli (madre), Celia (hermana).
2. ~~Nombre del repositorio~~ **Resuelto:** `ElMagoJ/garguayoFit` → https://elmagoj.github.io/garguayoFit/ (con F mayúscula). No lo renombres: la app instalada y sus datos van atados a esa URL.
3. ~~Activar Pages~~ **Hecho:** Source = GitHub Actions. Cada push a `main` publica solo.
4. ~~Firebase~~ **Resuelto (12/12):** proyecto `garguayofit` creado (Firestore en `eur3`, reglas publicadas, acceso con Google) y configuración pegada. Pendiente al publicar: añadir `<tu-usuario>.github.io` en Authentication → Configuración → Dominios autorizados.
5. ~~¿Repo público o privado?~~ **Resuelto: público** (con GitHub Free, Pages lo exige). Antes de subirlo quité tu correo de la UCM de los commits (ahora usan el noreply de GitHub) y la mención al pueblo; la web lleva `noindex`.

## Casos raros (diciembre) — resueltas

- Si se saltan la 2.ª serie, decide la siguiente hecha (la 2.ª de las hechas).
- Tras 30 días o más sin hacer un ejercicio, se propone lo mismo que la última vez.
- Se puede hacer una serie de más («Hacer otra serie»).

## Antes de Nochebuena (19/12)

6. **Rutinas de verdad para la familia.** ~~Empuje y Tirón~~ **Resuelto (19/12):** Jaco, Yoli y Celia ya usan la PPL buena (`ppl`), la misma que Pruebas. Pierna montado el 22/12 (prensa, extensión de cuádriceps, curl femoral sentado, aductores, abductores y gemelos en máquina de pie; 3 × 6-10 desde el 23/12).
7. ~~¿Quito Pruebas de «Cambiar de persona»?~~ **Decidido:** se queda visible la primera semana; cuando los tres la hayan probado, se esconde.
8. **¿«Incluir Pruebas» desmarcado por defecto en el panel?** Ahora viene marcado porque de momento solo Pruebas tiene datos. Cuando empiece la familia, mejor desmarcado.


## Pierna (22/12)

9. ~~¿Añado «Aductores»?~~ **Hecho (22/12).** La máquina de aductores trabaja la cara interna del muslo, que no está en tu lista, así que la he dejado sin músculos (sale en rojo en el catálogo). Si me dices que sí, lo añado; si no, márcale el que prefieras desde el panel.
10. **Animaciones de prensa y gemelos.** ~~Prensa horizontal~~ **Hecho:** vídeo de dominio público de los CDC. ~~Gemelos~~ **Hecho (22/12):** máquina de gemelos de pie con almohadillas en los hombros.

## Cinta (26/12, rama `cinta-andar`)

11. **Tu mensaje se cortó en «Pero sin…».** Lo he entendido como «sin publicarlo»: está en la rama `cinta-andar` y `main` no se ha tocado, así que a la familia no le cambia nada. ¿Era eso?
12. **¿Quieres que la cinta también suba sola?** Ahora propone lo mismo que la última vez. Si quieres progresión, dime qué sube (minutos, velocidad o inclinación), cuánto y cuándo.
13. **¿Con qué empieza cada uno?** La primera vez sale 20 min, 4 km/h y 0 %, que me lo he inventado como punto de partida suave. Se cambia por persona en Rutinas si la cinta está en su rutina.
14. **¿La pongo en la rutina de alguien?** De momento está solo en el catálogo: la pueden añadir en el gimnasio con «Añadir otro ejercicio» → «Cardio».
    - **Ojo al publicar:** espera a que sus móviles se actualicen antes de poner la cinta en una rutina (la versión sale en Ajustes). Un móvil con la versión antigua ignora la rutina entera si lleva un ejercicio que no conoce, y se queda con la anterior hasta que se actualice.
15. **¿Más ejercicios de cardio** (bici, elíptica, correr)? La base ya sirve para cualquiera que use duración, velocidad e inclinación. «+ Nuevo ejercicio» del panel sigue creando solo ejercicios de fuerza.

## Seguridad (26/12)

Repaso completo: sin nada crítico ni alto y sin claves filtradas en el código ni en el historial de git. Lo que se podía arreglar sin decidir nada está arreglado en la rama. Esto te toca a ti:

16. **Comprueba en la consola de Firebase que existe el documento `meta/lock`** (Firestore → Datos) y que las reglas publicadas son las de `firestore.rules`. Sin ese documento, la primera cuenta de Google que entre en el panel podría hacerse administradora.
17. **La clave de GitHub del panel** se guarda en el navegador, y la podría leer cualquier otra web que publiques en `elmagoj.github.io`. ¿Te vale con que solo dé acceso a este repositorio y caduque pronto, o prefieres que se borre al cerrar la pestaña (tendrías que pegarla cada vez)?
18. **La copia de seguridad del móvil lleva dentro el código de su enlace personal.** Quien reciba el archivo podría mandar entrenos a su nombre (no puede leer nada). ¿La quito de la copia? A cambio, al cambiar de móvil tendrían que abrir otra vez su enlace.
19. **Si un móvil abre un enlace con un código equivocado**, pierde el bueno y sus entrenos dejan de llegar al panel sin avisar (se quedan en el móvil). ¿Quieres que la app pregunte antes de cambiarlo?
20. **El repositorio es público** y en los documentos salen los nombres de tu familia y el parentesco. Si no te convence, lo quito (seguiría en el historial de git).
21. **No hay tope de uso en Firebase.** Quien tenga un enlace personal podría mandar entrenos sin límite y gastar la cuota gratis del día. ¿Activo App Check (Google comprueba que las peticiones vienen de la app)? Necesita que lo des de alta tú en la consola.

Comprobado el 26/12 en el Firebase real, solo leyendo y sin iniciar sesión: entrenos, enlaces, administradores y `meta/lock` responden «prohibido» (403). No se ha probado a escribir.

## Revisión con 8 agentes (26/12)

22. **El texto «10 o más repes: la próxima vez sube el peso»** sale en todas las series, como pediste, pero solo decide la 2.ª hecha. Si alguien hace 10 en la 1.ª y 9 en la 2.ª, la app promete una subida que no llega. ¿Lo dejo solo en la 2.ª?
23. **«Aperturas inversas… un brazo cada vez»:** la animación mueve los dos brazos a la vez. ¿Cambio el nombre o la grabas tú?
24. **Cambios en el gimnasio:** al pasar uno a la rutina de alguien, desaparecen de la lista sus otros cambios pendientes, porque solo cuentan los entrenos posteriores a la última vez que guardaste su rutina. ¿Prefieres que se queden hasta que decidas cada uno?
25. **He puesto «Arriba del todo»** como altura de la polea en «Jalón al pecho en polea con barra larga», que estaba vacía. Corrígelo si allí va distinto.
