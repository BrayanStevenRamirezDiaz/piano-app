import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Rutas relativas para que funcione también bajo /nombre-del-repositorio/ en GitHub Pages.
  base: './',
  build: { rolldownOptions: { input: { main: 'index.html', prueba: 'prueba.html' } } },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon-192.png'],
      // Sin redirección a index.html, para que prueba.html siga abriendo.
      // share-target.js recibe los archivos enviados con "Compartir".
      // woff2: la letra; mp3: las grabaciones del piano. Así también sirven sin internet.
      workbox: { navigateFallback: null, importScripts: ['share-target.js'], globPatterns: ['**/*.{js,css,html,woff2,mp3}'] },
      manifest: {
        name: 'Piano app',
        short_name: 'Piano',
        description: 'Practicar piano con un teclado MIDI',
        lang: 'es',
        display: 'fullscreen',
        background_color: '#0f2236',
        theme_color: '#0f2236',
        share_target: {
          action: './compartir',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            files: [
              {
                name: 'archivo',
                accept: [
                  'audio/midi', 'audio/x-midi', 'audio/mid', '.mid', '.midi',
                  'application/vnd.recordare.musicxml+xml', 'application/vnd.recordare.musicxml', '.musicxml', '.mxl',
                  'text/xml', 'application/xml', 'application/zip', 'application/octet-stream',
                ],
              },
            ],
          },
        },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
    }),
  ],
});
