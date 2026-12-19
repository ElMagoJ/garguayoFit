import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { resolve } from 'node:path'

// Lo que solo hace falta con red (Firebase) o solo en tu ordenador (el panel) va en ficheros "online-*",
// que NO entran en la caché sin conexión de los móviles: así la app de la familia no pesa más.
// "every": un fichero mezclado (con React, p. ej.) nunca se queda fuera de la caché; como mucho pesa algo más.
const onlineOnly = (ids: string[]) =>
  ids.length > 0 && ids.every((id) => /[\\/](firebase|@firebase|idb|tslib|src[\\/]dashboard|src[\\/]sync[\\/]firestoreTransport)[\\/.]/.test(id) || id.startsWith('\0'))

// En GitHub Pages la app vive en /<nombre-del-repo>/. El workflow pasa BASE_PATH.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? process.env.npm_package_version ?? '0.0.0') },
  build: {
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), dashboard: resolve(import.meta.dirname, 'dashboard.html') },
      output: {
        entryFileNames: (c) => (c.name === 'dashboard' ? 'assets/online-dashboard-[hash].js' : 'assets/[name]-[hash].js'),
        // Firebase siempre en ficheros propios: si no, el empaquetador puede mezclarlo con React.
        // El inicio de sesión (solo lo usa el panel) aparte, para que los móviles no lo descarguen.
        advancedChunks: {
          groups: [
            { name: 'firebase-auth', test: /node_modules[\\/]@?firebase[\\/]auth/, priority: 2 },
            { name: 'firebase', test: /node_modules[\\/](@?firebase|idb)[\\/]/, priority: 1 },
          ],
        },
        chunkFileNames: (c) => (onlineOnly(c.moduleIds) ? 'assets/online-[name]-[hash].js' : 'assets/[name]-[hash].js'),
        assetFileNames: (a) => (a.names.some((n) => n.startsWith('dashboard')) ? 'assets/online-[name]-[hash][extname]' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  plugins: [
    // El panel tiene su propio manifiesto (public/panel.webmanifest) para instalarse en el PC como
    // «GarguayoFit Panel». vite-plugin-pwa mete el de la app del móvil en todas las páginas: se quita
    // del panel para que Chrome no lo confunda con la app de la familia.
    {
      name: 'panel-manifest',
      apply: 'build',
      enforce: 'post',
      // Va al final, cuando dashboard.html ya está escrito (no está en la caché del service worker).
      writeBundle(opts) {
        const file = resolve(opts.dir ?? 'dist', 'dashboard.html')
        if (!existsSync(file)) return
        const html = readFileSync(file, 'utf8')
        writeFileSync(file, html.replace(/<link rel="manifest" href="[^"]*\/manifest\.webmanifest"[^>]*>/, ''))
      },
    },
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/favicon.svg'],
      manifest: {
        name: 'GarguayoFit',
        short_name: 'GarguayoFit',
        description: 'Tu rutina del gimnasio, paso a paso, con tus pesos de la última vez.',
        lang: 'es',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#131417',
        background_color: '#131417',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Todo (incluidas fotos y GIF) se precachea para funcionar sin conexión.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,webp,gif,woff2}'],
        // Los GIF pueden pesar varios MB; sin esto Workbox los omite en silencio.
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        // Los vídeos no van en el precache (Workbox no sirve peticiones Range desde él);
        // la app los descarga a esta caché al arrancar y se sirven con soporte de Range.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\.(mp4|webm)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'garguayofit-videos',
              rangeRequests: true,
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
        globIgnores: ['**/online-*', 'dashboard.html'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        // El panel no es parte de la app: que el service worker no lo sustituya por index.html.
        navigateFallbackDenylist: [/dashboard/],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
