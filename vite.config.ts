import { defineConfig } from 'vite';

// Rutas relativas para que funcione también bajo /nombre-del-repositorio/ en GitHub Pages.
export default defineConfig({ base: './' });
