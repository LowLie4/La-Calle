// Configuración de Vite: rutas relativas para poder publicar en GitHub Pages en cualquier subcarpeta.
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false },
  // Preempaquetar three al arrancar evita que Vite recargue la página la primera vez que se entra al local.
  optimizeDeps: { include: ['three', 'three/addons/loaders/GLTFLoader.js'] },
  build: { outDir: 'dist', chunkSizeWarningLimit: 900 },
});
