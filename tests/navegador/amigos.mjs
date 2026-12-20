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
function vigilar(p) {
  // «GL Driver Message … ReadPixels» lo emite el GPU por software del navegador headless al hacer capturas en 3D.
  p.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[${m.type()}] ${m.text()}`);
  });
  p.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));
  return p;
}
async function abrir(p, url = URL) {
  await p.goto(url);
  await p.waitForFunction(() => /destartalado/.test(document.querySelector('#registro')?.textContent ?? ''), null, { timeout: 30000 });
  return p;
}
async function jugador(url = URL) {
  const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  return abrir(vigilar(await contexto.newPage()), url);
}
const registro = (p) => p.textContent('#registro');
const estadoDe = (p) => p.evaluate(() => window.laCalle.estado());
/** La «red»: copia las calles del servidor de prueba de un navegador al otro. */
async function pasarServidor(de, a) {
  const datos = await de.evaluate((k) => localStorage.getItem(k), SERVIDOR);
  await a.evaluate(([k, v]) => localStorage.setItem(k, v), [SERVIDOR, datos]);
}
async function entrar(p, email, { yaAbierta = false } = {}) {
  if (!yaAbierta) await p.click('[data-pestana="amigos"]'); // la pestaña Amigos es la 8 desde que existe Misiones
  await p.waitForSelector('form[data-amigos="enlace"]');
  await p.fill('form[data-amigos="enlace"] input[name="email"]', email);
  await p.click('form[data-amigos="enlace"] button[type="submit"]');
  await p.waitForSelector('form[data-amigos="crear"]');
}
const esperarCalle = (p) => p.waitForFunction(() => window.laCalle?.enLinea()?.ultimaSync, null, { timeout: 20000 });

try {
  // 1. Ana entra con su correo y abre una calle con 3 vecinos automáticos (de 6 sitios: quedan 2 para amigos).
  const ana = await jugador();
  assert.match(await ana.textContent('#pestanas'), /Amigos/);
  await entrar(ana, 'ana@prueba.es');
  await ana.screenshot({ path: 'capturas/10-amigos.png' });
  assert.equal(await ana.inputValue('form[data-amigos="crear"] select[name="bots"]'), '5', 'por defecto, la calle llena de vecinos');
  await ana.fill('form[data-amigos="crear"] input[name="nombreCalle"]', 'Calle del Olmo');
  await ana.fill('form[data-amigos="crear"] input[name="nombreLocal"]', 'Casa Ana');
  await ana.selectOption('form[data-amigos="crear"] select[name="bots"]', '3');
  await ana.click('form[data-amigos="crear"] button[type="submit"]');
  await ana.waitForURL(URL); // recarga
  await esperarCalle(ana);
  assert.match(await registro(ana), /Juegas en la calle «Calle del Olmo»/);
  assert.equal(await ana.isVisible('#en-linea'), true);
  const { codigo } = await ana.evaluate(() => window.laCalle.enLinea());
  assert.match(codigo, /^[A-Z2-9]{6}$/);
  let e = await estadoDe(ana);
  assert.equal(e.locales[e.jugador].nombre, 'Casa Ana');
  assert.equal(e.locales.length, 4);
  assert.equal(e.locales.filter((l) => l.bot).length, 3);
  // La partida en solitario sigue como estaba.
  const solo = await ana.evaluate(() => JSON.parse(localStorage.getItem('la-calle:partida')).estado.locales[0].nombre);
  assert.equal(solo, 'El Rincón de la Esquina');
  console.log(`✔ crear calle con 3 vecinos automáticos (código ${codigo})`);

  // 1b. Enlace de invitación.
  await ana.click('[data-pestana="amigos"]');
  await ana.click('button[data-amigos="copiar-enlace"]');
  await ana.waitForFunction(() => /Enlace de invitación copiado/.test(document.querySelector('#aviso-flotante')?.textContent ?? ''));
  const enlace = await ana.evaluate(() => navigator.clipboard.readText());
  assert.equal(enlace, `${URL}&unirse=${codigo}`);
  await ana.click('[data-pestana="amigos"]'); // cerrar
  console.log(`✔ copiar enlace de invitación (${enlace})`);

  // 2. Beto abre el enlace (sin sesión): se abre Amigos, entra y el código ya está puesto. La calle crece.
  const beto = await jugador(enlace.replace(codigo, codigo.toLowerCase()));
  assert.equal(beto.url(), URL, 'el parámetro ?unirse= se limpia de la dirección');
  await beto.waitForSelector('.invitacion');
  assert.match(await beto.textContent('.invitacion'), new RegExp(`invitado a una calle \\(código ${codigo}\\)`));
  await pasarServidor(ana, beto);
  await entrar(beto, 'beto@prueba.es', { yaAbierta: true });
  assert.equal(await beto.inputValue('form[data-amigos="unirse"] input[name="codigo"]'), codigo);
  await beto.screenshot({ path: 'capturas/12-amigos-invitacion.png' });
  await beto.fill('form[data-amigos="unirse"] input[name="nombreLocal"]', 'Bar Beto');
  await beto.click('form[data-amigos="unirse"] button[type="submit"]');
  await beto.waitForURL(URL);
  await esperarCalle(beto);
  assert.equal(await beto.evaluate(() => localStorage.getItem('la-calle:invitacion')), null, 'la invitación se olvida al unirse');
  e = await estadoDe(beto);
  assert.equal(e.jugador, 4, 'la calle crece: Beto abre en el sitio libre del final');
  assert.equal(e.locales.length, 5);
  assert.equal(e.locales.filter((l) => l.bot).length, 3);
  assert.equal(e.locales[e.jugador].nombre, 'Bar Beto');
  assert.equal(e.locales[e.jugador].dinero, 2000);
  assert.equal(e.locales[0].nombre, 'Casa Ana');
  const indiceBeto = e.jugador;
  console.log('✔ unirse con el enlace de invitación');

  // 3. Ana sincroniza y ve llegar a Beto.
  await pasarServidor(beto, ana);
  await ana.evaluate(() => window.laCalle.sincronizar());
  e = await estadoDe(ana);
  assert.equal(e.locales[indiceBeto].nombre, 'Bar Beto');
  assert.equal(e.locales[indiceBeto].bot, undefined);
  assert.match(await registro(ana), /Bar Beto ha abierto en la calle/);
  await ana.keyboard.press('6');
  assert.match(await ana.textContent('#contenido'), /Bar Beto\s*Amigo/);
  // Beto acaba de sincronizar: punto verde de conectado.
  assert.equal(await ana.isVisible(`.fila-local[data-local="${indiceBeto}"] .conexion.conectado .punto-conexion`), true);
  assert.equal(await ana.isVisible(`.fila-local[data-local="0"] .conexion`), false, 'en tu local no hace falta');
  assert.match(await ana.textContent('.clasificacion-carrera'), /Casa Ana[\s\S]*🪙/);
  await ana.screenshot({ path: 'capturas/13-amigos-calle-conectados.png' });
  await ana.keyboard.press('6');
  console.log('✔ el vecino nuevo aparece en la calle, conectado');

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

  // 4b. Avisos al momento: Cris (otra pestaña del navegador de Ana, que comparte el servidor de prueba) se une
  // y cambia algo; Ana recibe el aviso (en Supabase, Realtime) y sincroniza sin esperar a su turno.
  // (Cris abre la página en la calle de Ana, porque la calle elegida se guarda en el navegador, pero aún sin cuenta.)
  const cris = vigilar(await ana.context().newPage());
  await cris.goto(URL);
  await cris.waitForFunction(() => window.laCalle?.estado(), null, { timeout: 30000 });
  await entrar(cris, 'cris@prueba.es');
  await cris.fill('form[data-amigos="unirse"] input[name="codigo"]', codigo);
  await cris.fill('form[data-amigos="unirse"] input[name="nombreLocal"]', 'Freiduría Cris');
  await cris.click('form[data-amigos="unirse"] button[type="submit"]');
  await cris.waitForURL(URL);
  await esperarCalle(cris);
  const indiceCris = (await estadoDe(cris)).jugador;
  assert.equal(indiceCris, 5, 'la calle ya tiene sus 6 locales');
  const avisosAntes = (await ana.evaluate(() => window.laCalle.enLinea())).avisosRecibidos;
  cris.once('dialog', (d) => d.accept('Freiduría La Ola de Cris'));
  await cris.click('#nombre-local');
  const t0 = Date.now();
  await ana.waitForFunction(([i]) => window.laCalle.estado().locales[i]?.nombre === 'Freiduría La Ola de Cris', [indiceCris], { timeout: 6000 });
  const avisosDespues = (await ana.evaluate(() => window.laCalle.enLinea())).avisosRecibidos;
  assert.ok(avisosDespues > avisosAntes, 'Ana recibió el aviso de Cris');
  console.log(`✔ aviso al momento entre jugadores (${Date.now() - t0} ms)`);
  await cris.close();

  // 4c. «hace X»: Beto lleva 10 minutos sin conectarse (en el servidor de Ana).
  await ana.evaluate((k) => {
    const datos = JSON.parse(localStorage.getItem(k));
    datos[0].conexiones['prueba-beto@prueba.es'] = Date.now() - 10 * 60 * 1000;
    localStorage.setItem(k, JSON.stringify(datos));
  }, SERVIDOR);
  await ana.evaluate(() => window.laCalle.sincronizar());
  await ana.keyboard.press('6');
  assert.match(await ana.textContent(`.fila-local[data-local="${indiceBeto}"] .conexion`), /^hace 10 min$/);
  assert.equal(await ana.isVisible(`.fila-local[data-local="${indiceBeto}"] .punto-conexion`), false);
  await ana.locator('.clasificacion-carrera').scrollIntoViewIfNeeded();
  await ana.screenshot({ path: 'capturas/17-amigos-carrera.png' });
  console.log('✔ última conexión: «hace 10 min»');

  // 4d. Ana visita el local de Beto por dentro (solo mirar) y vuelve con Esc o con el botón.
  const dineroAna = (await estadoDe(ana)).locales[0].dinero;
  await ana.click(`.fila-local[data-local="${indiceBeto}"] button[data-visitar]`);
  let v = await ana.evaluate(() => window.laCalle.vista());
  assert.equal(v.vista, 'interior');
  assert.equal(v.visitando, indiceBeto);
  assert.match(await ana.textContent('#estado-edicion'), /Visitando: Bar Beto/);
  // Nota media y reseñas destacadas del vecino (o «Aún sin reseñas» si acaba de abrir).
  assert.match(await ana.textContent('#estado-edicion .resenas-visita'), /★|Aún sin reseñas/);
  await ana.screenshot({ path: 'capturas/14-amigos-visita.png' });
  await ana.keyboard.press('1'); // Tienda: comprar no se puede de visita
  await ana.click('#contenido button[data-filtro="decoracion"]'); // artículos baratos, que Ana sí puede pagar
  await ana.click('#contenido button[data-accion="elegirObjeto"]:not([disabled])');
  await ana.waitForFunction(() => /Estás de visita/.test(document.querySelector('#aviso-flotante')?.textContent ?? ''));
  assert.equal((await ana.evaluate(() => window.laCalle.vista())).visitando, indiceBeto);
  await ana.click('[data-pestana="mobiliario"]'); // cerrar la ventana de la Tienda
  await ana.keyboard.press('Escape');
  v = await ana.evaluate(() => window.laCalle.vista());
  assert.equal(v.visitando, null);
  assert.equal(v.vista, 'interior', 'Esc te deja en tu local');
  await ana.keyboard.press('6');
  await ana.click(`.fila-local[data-local="${indiceBeto}"] button[data-visitar]`);
  await ana.click('#estado-edicion button[data-edicion="volver"]');
  assert.equal((await ana.evaluate(() => window.laCalle.vista())).visitando, null);
  assert.equal((await estadoDe(ana)).locales[0].dinero >= dineroAna, true, 'de visita no se gasta nada');
  await ana.keyboard.press('e'); // a la calle
  console.log('✔ visitar el local de un amigo y volver');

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

  // 6b. Entrar con Google (en el modo de prueba entra directo) y no queda ningún rastro de Discord.
  const gg = await jugador();
  await gg.click('[data-pestana="amigos"]');
  await gg.waitForSelector('button[data-amigos="google"]');
  assert.equal(await gg.locator('button[data-amigos="discord"]').count(), 0, 'ya no hay botón de Discord');
  assert.match(await gg.textContent('button[data-amigos="google"]'), /Entrar con Google/);
  await gg.screenshot({ path: 'capturas/18-amigos-google.png' });
  await gg.click('button[data-amigos="google"]');
  await gg.waitForSelector('form[data-amigos="crear"]');
  assert.match(await gg.textContent('#contenido'), /Jugador de Google/);
  console.log('✔ entrar con Google');

  // 7. En solitario, con WebGL: visitar en 3D el local de un vecino automático.
  const nav3d = await chromium.launch();
  try {
    const p = vigilar(await (await nav3d.newContext({ viewport: { width: 1440, height: 900 } })).newPage());
    await abrir(p, URL.replace('?red-prueba', ''));
    await p.waitForFunction(() => { const v = window.laCalle.vista(); return v.en3d && v.modelos && v.personajes; }, null, { timeout: 30000 });
    await p.keyboard.press('6');
    await p.click('.fila-local[data-local="2"] button[data-visitar]');
    await p.waitForFunction(() => { const v = window.laCalle.vista(); return v.vista === 'interior' && v.en3d && v.visitando === 2; }, null, { timeout: 20000 });
    const nombreBot = (await p.evaluate(() => window.laCalle.estado().locales[2].nombre));
    assert.match(await p.textContent('#estado-edicion'), new RegExp(`Visitando: ${nombreBot}`));
    await p.keyboard.press('6'); // cerrar la ventana para ver el local entero
    await p.waitForTimeout(1500);
    await p.screenshot({ path: 'capturas/15-visita-3d.png' });
    // Un clic en el plano no selecciona nada (no hay botones de edición).
    const caja = await p.locator('#interior3d').boundingBox();
    await p.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2);
    assert.equal(await p.locator('#estado-edicion [data-edicion="mover"]').count(), 0);
    await p.keyboard.press('Escape');
    const v3 = await p.evaluate(() => window.laCalle.vista());
    assert.equal(v3.visitando, null);
    assert.equal(v3.vista, 'interior');
    await p.waitForTimeout(500);
    await p.screenshot({ path: 'capturas/16-vuelta-a-mi-local-3d.png' });
    console.log(`✔ visitar en 3D el local de un vecino automático (${nombreBot}) y volver`);
  } finally {
    await nav3d.close();
  }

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
