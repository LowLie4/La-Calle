// Comprobación en un navegador headless: carga, compras, precios, progreso sin conexión y consola limpia.
// Uso: npm run navegador   (guarda capturas en capturas/)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

// Playwright viene preinstalado globalmente; require respeta NODE_PATH (import no).
const { chromium } = createRequire(import.meta.url)('playwright');

const PUERTO = 8123;
const URL = `http://localhost:${PUERTO}/index.html`;
const CLAVE = 'la-calle:partida';
const ESCALA = Number(process.env.ESCALA || 1);
mkdirSync('capturas', { recursive: true });


/** Modifica la partida guardada y recarga, evitando que el guardado al salir pise el cambio. */
async function modificarPartida(pagina, fn) {
  await pagina.evaluate(fn);
  await pagina.evaluate(() => { Storage.prototype.setItem = () => {}; }); // la página vieja ya no puede guardar
  await pagina.goto('about:blank');
  await pagina.goto(URL);
}

const servidor = spawn('python3', ['-m', 'http.server', String(PUERTO)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const errores = [];
const navegador = await chromium.launch();
try {
  const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESCALA });
  const pagina = await contexto.newPage();
  pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errores.push(`[${m.type()}] ${m.text()}`); });
  pagina.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));

  // 1. Partida nueva.
  await pagina.goto(URL);
  await pagina.waitForTimeout(1500);
  assert.equal(await pagina.textContent('#dinero'), '20,00');
  assert.match(await pagina.textContent('#registro'), /destartalado/);
  await pagina.screenshot({ path: 'capturas/1-inicio.png' });
  console.log('✔ partida nueva');

  // 2. Inyectar dinero y comprar una mesa.
  await modificarPartida(pagina, () => {
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    d.estado.locales[0].dinero = 10000000;
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pagina.waitForTimeout(800);
  await pagina.keyboard.press('2');
  await pagina.click('button[data-accion="comprarMejora"][data-id="mesas"]');
  let estado = await pagina.evaluate(() => window.laCalle.estado());
  assert.equal(estado.locales[0].niveles.mesas, 1);
  assert.match(await pagina.textContent('#registro'), /Mesas \(nivel 1\)/);
  await pagina.keyboard.press('5');
  for (const id of ['toldo', 'rotulo', 'luces', 'escaparate']) await pagina.click(`button[data-accion="comprarMejora"][data-id="${id}"]`);
  await pagina.keyboard.press('2');
  await pagina.click('button[data-accion="comprarMejora"][data-id="terraza"]');
  await pagina.click('button[data-accion="comprarMejora"][data-id="manteles"]');
  console.log('✔ compras');

  // 3. Precio válido y no válido.
  await pagina.keyboard.press('4');
  await pagina.fill('input[data-precio="bocadillo_tortilla"]', '5.2');
  await pagina.keyboard.press('Tab');
  estado = await pagina.evaluate(() => window.laCalle.estado());
  assert.equal(estado.locales[0].platos.bocadillo_tortilla.precio, 520);
  await pagina.fill('input[data-precio="bocadillo_tortilla"]', '-3');
  await pagina.keyboard.press('Tab');
  await pagina.waitForTimeout(100);
  assert.match(await pagina.textContent('#aviso-flotante'), /precio/i);
  estado = await pagina.evaluate(() => window.laCalle.estado());
  assert.equal(estado.locales[0].platos.bocadillo_tortilla.precio, 520);
  await pagina.screenshot({ path: 'capturas/2-menu.png' });
  console.log('✔ precios');

  // 4. Investigar una receta.
  await pagina.keyboard.press('1');
  await pagina.click('button[data-accion="comprarMejora"][data-id="freidora"]');
  await pagina.keyboard.press('4');
  await pagina.click('button[data-accion="investigarPlato"][data-id="croquetas_caseras"]');
  estado = await pagina.evaluate(() => window.laCalle.estado());
  assert.equal(estado.locales[0].platos.croquetas_caseras.desbloqueado, true);
  console.log('✔ investigación');

  // 5. Progreso sin conexión: retrasamos la partida 5 horas reales (límite 4 h).
  await modificarPartida(pagina, () => {
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    d.estado.intervalo -= 5 * 576;
    d.estado.inicio -= 5 * 576;
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pagina.waitForSelector('#ausencia[open]', { timeout: 5000 });
  const textoAusencia = await pagina.textContent('#ausencia');
  assert.match(textoAusencia, /5 h/);
  assert.match(textoAusencia, /cerrado 1 h/);
  await pagina.screenshot({ path: 'capturas/3-ausencia.png' });
  await pagina.click('#ausencia button');
  console.log('✔ progreso sin conexión');

  // 6. Ver avanzar la simulación en directo.
  const antes = (await pagina.evaluate(() => window.laCalle.estado())).intervalo;
  await pagina.waitForTimeout(7000);
  const despues = (await pagina.evaluate(() => window.laCalle.estado())).intervalo;
  assert.ok(despues > antes, 'la simulación avanza en directo');
  await pagina.keyboard.press('6');
  await pagina.screenshot({ path: 'capturas/4-local.png' });
  console.log('✔ simulación en directo');

  // 7. Partida guardada corrupta: se empieza de cero sin errores.
  await modificarPartida(pagina, () => localStorage.setItem('la-calle:partida', '{roto'));
  await pagina.waitForTimeout(800);
  assert.equal(await pagina.textContent('#dinero'), '20,00');
  console.log('✔ partida corrupta');

  // 8. De noche (desplazando el reloj) y en móvil.
  const noche = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESCALA });
  await noche.addInitScript(() => {
    const EPOCA = Date.UTC(2026, 0, 1);
    const real = Date.now.bind(Date);
    const desfase = (() => { const t = real(); const dia = Math.floor((t - EPOCA) / 1800000); return EPOCA + dia * 1800000 + 22 / 24 * 1800000 - t; })();
    Date.now = () => real() + desfase;
  });
  const pn = await noche.newPage();
  pn.on('pageerror', (e) => errores.push(`[pageerror noche] ${e.message}`));
  await pn.goto(URL);
  await pn.waitForTimeout(500);
  await modificarPartida(pn, () => {
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    Object.assign(d.estado.locales[0].niveles, { mesas: 8, toldo: 3, rotulo: 5, luces: 4, escaparate: 1, terraza: 2, manteles: 1 });
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pn.waitForTimeout(6000);
  await pn.screenshot({ path: 'capturas/5-noche.png' });
  const movil = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: ESCALA, isMobile: true });
  const pm = await movil.newPage();
  pm.on('pageerror', (e) => errores.push(`[pageerror móvil] ${e.message}`));
  await pm.goto(URL);
  await pm.waitForTimeout(1000);
  await pm.screenshot({ path: 'capturas/6-movil.png', fullPage: true });
  console.log('✔ noche y móvil');

  assert.deepEqual(errores, [], 'sin errores en la consola');
  console.log('✔ consola sin errores');
} catch (e) {
  console.error('✘', e.message);
  if (errores.length) console.error(errores.join('\n'));
  process.exitCode = 1;
} finally {
  await navegador.close();
  servidor.kill();
}
