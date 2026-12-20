// Configuración de Vite: rutas relativas para poder publicar en GitHub Pages en cualquier subcarpeta.
import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { VERSION } from './js/version.js';

/** Todos los archivos de una carpeta (rutas relativas a `raiz`, con «/»), en orden. */
function archivos(raiz, carpeta) {
  const base = join(raiz, carpeta);
  if (!existsSync(base)) return [];
  const salida = [];
  const recorrer = (dir) => {
    for (const nombre of readdirSync(dir).sort()) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else salida.push(relative(raiz, ruta).split('\\').join('/'));
    }
  };
  recorrer(base);
  return salida;
}

const huella = (raiz, rutas) => {
  const h = createHash('sha1');
  for (const r of rutas) { h.update(r); h.update(readFileSync(join(raiz, r))); }
  return h.digest('hex').slice(0, 10);
};

/**
 * PWA: al acabar el build rellena dist/sw.js con la versión del juego, la huella del build y las listas de archivos
 * que debe guardar para funcionar sin conexión (código con huella, iconos y manifiesto; modelos, texturas y miniaturas).
 */
function pwa() {
  let salida = 'dist';
  return {
    name: 'la-calle-pwa',
    apply: 'build',
    configResolved(c) { salida = resolve(c.root, c.build.outDir); },
    closeBundle: {
      order: 'post',
      handler() {
        const archivoSw = join(salida, 'sw.js');
        if (!existsSync(archivoSw)) return;
        const app = ['./', 'index.html', 'manifest.webmanifest', ...archivos(salida, 'iconos'), ...archivos(salida, 'assets')];
        const estaticos = ['modelos', 'texturas', 'miniaturas'].flatMap((c) => archivos(salida, c));
        const build = huella(salida, ['index.html']);
        const cambios = {
          __VERSION__: VERSION,
          __BUILD__: build,
          __ESTATICOS__: huella(salida, estaticos),
          __PRECACHE_APP__: JSON.stringify(app),
          __PRECACHE_ESTATICOS__: JSON.stringify(estaticos),
        };
        let texto = readFileSync(archivoSw, 'utf8');
        for (const [marca, valor] of Object.entries(cambios)) texto = texto.split(marca).join(valor);
        writeFileSync(archivoSw, texto);
        console.log(`[pwa] sw.js: versión ${VERSION}, build ${build}, ${app.length} archivos de código y ${estaticos.length} de modelos/texturas`);
      },
    },
  };
}

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false },
  // Preempaquetar three al arrancar evita que Vite recargue la página la primera vez que se entra al local.
  optimizeDeps: { include: ['three', 'three/addons/loaders/GLTFLoader.js'] },
  build: { outDir: 'dist', chunkSizeWarningLimit: 900 },
  plugins: [pwa()],
});
