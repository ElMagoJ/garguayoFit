# Preguntas para ti

Dudas que solo puedes resolver tú. Mientras tanto he tomado la opción indicada.

1. ~~Nombres de los perfiles~~ → resuelto: Jaco (padre), Yoli (madre), Celia (hermana).
2. **Nombre del repositorio en GitHub.** El workflow calcula la ruta sola, pero la URL que les mandes será `https://<tu-usuario>.github.io/<repo>/`. Elige el nombre antes de instalarla en sus móviles: si cambias la URL después, la app instalada no se mueve con ella y los datos se quedan en la antigua (tendrían que pasar por Guardar copia / Recuperar copia).
3. **Activar Pages:** en el repo, Settings → Pages → Source: "GitHub Actions". Es un paso que solo puedes hacer tú.
4. **Firebase:** crear el proyecto y pegar su `firebaseConfig` en `src/sync/firebaseConfig.ts` (pasos en el README). Sin eso, la app funciona solo en local y el panel abre en modo demo.
5. **¿Repo público o privado?** GitHub Pages gratis exige repo público. No hay datos personales en el código (tu email no aparece; la configuración de Firebase es pública por diseño), pero las rutinas de ejemplo y los nombres Jaco/Yoli/Celia sí se verían.
