// Genera las imágenes cuadradas del catálogo de muebles (public/miniaturas/<id>.png) a partir de los modelos
// del interior. Volver a ejecutarlo al añadir un objeto: node herramientas/miniaturas.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { IDS_OBJETOS } from '../js/sim/datos/objetos.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const PUERTO = 5195;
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
  for (const id of IDS_OBJETOS) {
    const datos = await pagina.evaluate((t) => window.fotografiar(t), id);
    writeFileSync(`public/miniaturas/${id}.png`, Buffer.from(datos.split(',')[1], 'base64'));
    console.log('·', id);
  }
} finally {
  await navegador.close();
  servidor.kill();
}
