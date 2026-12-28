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
      workbox: { navigateFallback: null },
      manifest: {
        name: 'Piano app',
        short_name: 'Piano',
        description: 'Practicar piano con un teclado MIDI',
        lang: 'es',
        display: 'fullscreen',
        background_color: '#1f1f1f',
        theme_color: '#1f1f1f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
    }),
  ],
});
