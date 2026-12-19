// Calles con amigos en un navegador headless, con el servidor de prueba (servidor/sync.js dentro de la página).
// Dos jugadores en dos navegadores distintos; los datos del «servidor» se pasan de uno a otro como haría la red.
// Uso: npm run navegador:amigos   (lo lanza también npm run navegador)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const PUERTO = Number(process.env.PUERTO_AMIGOS || 5198);
const URL = `http://localhost:${PUERTO}/index.html?red-prueba`;
const SERVIDOR = 'la-calle:prueba-servidor';
mkdirSync('capturas', { recursive: true });

const servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PUERTO), '--strictPort'],
  { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((listo, fallo) => {
  const t = setTimeout(() => fallo(new Error('Vite no arrancó')), 20000);
  servidor.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); listo(); } });
});

const errores = [];
// Sin WebGL: aquí se prueba el juego en línea, no el 3D (y recargar a mitad de descarga de modelos ensucia la consola).
const navegador = await chromium.launch({ args: ['--disable-3d-apis'] });
async function jugador() {
  const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await contexto.newPage();
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errores.push(`[${m.type()}] ${m.text()}`); });
  p.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));
  await p.goto(URL);
  await p.waitForFunction(() => /destartalado/.test(document.querySelector('#registro')?.textContent ?? ''), null, { timeout: 30000 });
  return p;
}
const registro = (p) => p.textContent('#registro');
const estadoDe = (p) => p.evaluate(() => window.laCalle.estado());
/** La «red»: copia las calles del servidor de prueba de un navegador al otro. */
async function pasarServidor(de, a) {
  const datos = await de.evaluate((k) => localStorage.getItem(k), SERVIDOR);
  await a.evaluate(([k, v]) => localStorage.setItem(k, v), [SERVIDOR, datos]);
}
async function entrar(p, email) {
  await p.click('[data-pestana="amigos"]'); // la pestaña Amigos es la 8 desde que existe Misiones
  await p.waitForSelector('form[data-amigos="enlace"]');
  await p.fill('form[data-amigos="enlace"] input[name="email"]', email);
  await p.click('form[data-amigos="enlace"] button[type="submit"]');
  await p.waitForSelector('form[data-amigos="crear"]');
}
const esperarCalle = (p) => p.waitForFunction(() => window.laCalle?.enLinea()?.ultimaSync, null, { timeout: 20000 });

try {
  // 1. Ana entra con su correo y abre una calle.
  const ana = await jugador();
  assert.match(await ana.textContent('#pestanas'), /Amigos/);
  await entrar(ana, 'ana@prueba.es');
  await ana.screenshot({ path: 'capturas/10-amigos.png' });
  await ana.fill('form[data-amigos="crear"] input[name="nombreCalle"]', 'Calle del Olmo');
  await ana.fill('form[data-amigos="crear"] input[name="nombreLocal"]', 'Casa Ana');
  await ana.click('form[data-amigos="crear"] button[type="submit"]');
  await ana.waitForURL(URL); // recarga
  await esperarCalle(ana);
  assert.match(await registro(ana), /Juegas en la calle «Calle del Olmo»/);
  assert.equal(await ana.isVisible('#en-linea'), true);
  const { codigo } = await ana.evaluate(() => window.laCalle.enLinea());
  assert.match(codigo, /^[A-Z2-9]{6}$/);
  let e = await estadoDe(ana);
  assert.equal(e.locales[e.jugador].nombre, 'Casa Ana');
  assert.equal(e.locales.filter((l) => l.bot).length, 5);
  // La partida en solitario sigue como estaba.
  const solo = await ana.evaluate(() => JSON.parse(localStorage.getItem('la-calle:partida')).estado.locales[0].nombre);
  assert.equal(solo, 'El Rincón de la Esquina');
  console.log(`✔ crear calle (código ${codigo})`);

  // 2. Beto se une con el código (en minúsculas) y ocupa el hueco de un bot.
  const beto = await jugador();
  await pasarServidor(ana, beto);
  await entrar(beto, 'beto@prueba.es');
  await beto.fill('form[data-amigos="unirse"] input[name="codigo"]', codigo.toLowerCase());
  await beto.fill('form[data-amigos="unirse"] input[name="nombreLocal"]', 'Bar Beto');
  await beto.click('form[data-amigos="unirse"] button[type="submit"]');
  await beto.waitForURL(URL);
  await esperarCalle(beto);
  e = await estadoDe(beto);
  assert.notEqual(e.jugador, 0);
  assert.equal(e.locales[e.jugador].nombre, 'Bar Beto');
  assert.equal(e.locales[e.jugador].dinero, 2000);
  assert.equal(e.locales[0].nombre, 'Casa Ana');
  const indiceBeto = e.jugador;
  console.log('✔ unirse con el código');

  // 3. Ana sincroniza y ve llegar a Beto.
  await pasarServidor(beto, ana);
  await ana.evaluate(() => window.laCalle.sincronizar());
  e = await estadoDe(ana);
  assert.equal(e.locales[indiceBeto].nombre, 'Bar Beto');
  assert.equal(e.locales[indiceBeto].bot, undefined);
  assert.match(await registro(ana), /Bar Beto ha abierto en la calle/);
  await ana.keyboard.press('6');
  assert.match(await ana.textContent('#contenido'), /Bar Beto\s*Amigo/);
  console.log('✔ el vecino nuevo aparece en la calle');

  // 4. Ana cambia el nombre del local: se envía sola y Beto la ve al sincronizar.
  ana.once('dialog', (d) => d.accept('Casa Ana y Familia'));
  await ana.click('#nombre-local');
  await ana.waitForFunction(() => window.laCalle.enLinea().pendientes === 1);
  await ana.waitForFunction(() => window.laCalle.enLinea().pendientes === 0, null, { timeout: 10000 }); // se envía en ~1,5 s
  await pasarServidor(ana, beto);
  await beto.evaluate(() => window.laCalle.sincronizar());
  e = await estadoDe(beto);
  assert.equal(e.locales[0].nombre, 'Casa Ana y Familia');
  console.log('✔ los cambios llegan al otro jugador');

  // 5. Trampa: dinero inventado en la copia del navegador. El servidor manda.
  await beto.evaluate((i) => {
    const guardarDeVerdad = Storage.prototype.setItem;
    const clave = Object.keys(localStorage).find((k) => k.startsWith('la-calle:calle:'));
    const d = JSON.parse(localStorage.getItem(clave));
    d.estado.locales[i].dinero = 99999999;
    guardarDeVerdad.call(localStorage, clave, JSON.stringify(d));
    Storage.prototype.setItem = () => {}; // que la página no pise la trampa al salir
  }, indiceBeto);
  await beto.goto('about:blank');
  await beto.goto(URL);
  await esperarCalle(beto);
  e = await estadoDe(beto);
  assert.ok(e.locales[indiceBeto].dinero < 10000, `dinero corregido (${e.locales[indiceBeto].dinero})`);
  console.log('✔ el dinero inventado en el navegador no cuela');

  // 6. Ana vuelve a su partida en solitario.
  await ana.click('[data-pestana="amigos"]');
  await ana.waitForSelector('button[data-amigos="solo"]');
  await ana.screenshot({ path: 'capturas/11-amigos-calle.png' });
  await ana.click('button[data-amigos="solo"]');
  await ana.waitForURL(URL);
  await ana.waitForFunction(() => window.laCalle?.estado());
  e = await estadoDe(ana);
  assert.equal(e.locales[e.jugador].nombre, 'El Rincón de la Esquina');
  assert.equal(await ana.evaluate(() => window.laCalle.enLinea()), null);
  assert.equal(await ana.isVisible('#en-linea'), false);
  console.log('✔ volver al solitario');

  assert.deepEqual(errores, [], 'sin errores en la consola');
  console.log('✔ consola sin errores');
} catch (err) {
  console.error('✘', err.message);
  if (errores.length) console.error(errores.join('\n'));
  process.exitCode = 1;
} finally {
  await navegador.close();
  servidor.kill();
}
