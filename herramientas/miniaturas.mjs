// Genera las imágenes cuadradas del catálogo de muebles (public/miniaturas/<id>.png) a partir de los modelos
// del interior. Volver a ejecutarlo al añadir un objeto: node herramientas/miniaturas.mjs
// Por defecto solo hace las que faltan (no toca las que ya existen); con --todas rehace todas.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { IDS_OBJETOS } from '../js/sim/datos/objetos.js';
import { IDS_OBJETOS_COMERCIO } from '../js/sim/datos/comercio/objetos.js';

// Los muebles de las dos líneas de negocio (los compartidos no se repiten).
const TODOS = [...new Set([...IDS_OBJETOS, ...IDS_OBJETOS_COMERCIO])];

const { chromium } = createRequire(import.meta.url)('playwright');
const PUERTO = 5195;
const TODAS = process.argv.includes('--todas');
const servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PUERTO), '--strictPort'],
  { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((listo) => servidor.stdout.on('data', (d) => { if (String(d).includes('Local')) listo(); }));
const navegador = await chromium.launch();
try {
  const pagina = await navegador.newPage();
  pagina.on('pageerror', (e) => console.error('Error en la página:', e.message));
  await pagina.goto(`http://localhost:${PUERTO}/herramientas/miniaturas.html`);
  const modelos = await pagina.evaluate(() => window.listo);
  console.log(`${modelos} modelos cargados`);
  mkdirSync('public/miniaturas', { recursive: true });
  for (const id of TODOS) {
    if (!TODAS && existsSync(`public/miniaturas/${id}.png`)) continue;
    const datos = await pagina.evaluate((t) => window.fotografiar(t), id);
    writeFileSync(`public/miniaturas/${id}.png`, Buffer.from(datos.split(',')[1], 'base64'));
    console.log('·', id);
  }
} finally {
  await navegador.close();
  servidor.kill();
}
