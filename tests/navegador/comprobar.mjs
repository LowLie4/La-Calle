// Comprobación en un navegador headless: carga, compras, precios, progreso sin conexión y consola limpia.
// Uso: npm run navegador   (guarda capturas en capturas/)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

// Playwright viene preinstalado globalmente; require respeta NODE_PATH (import no).
const { chromium } = createRequire(import.meta.url)('playwright');

const PUERTO = Number(process.env.PUERTO || 5199); // cambia el puerto para lanzar varias comprobaciones a la vez
const URL = `http://localhost:${PUERTO}/index.html`;
const CLAVE = 'la-calle:partida';
const ESCALA = Number(process.env.ESCALA || 1);
mkdirSync('capturas', { recursive: true });


/** Hace clic en el centro de una casilla del plano del interior (en la vista 3D o en la 2D de reserva). */
async function clicEnCasilla(pagina, zona, x, y) {
  const punto = await pagina.evaluate(([zona, x, y]) => window.laCalle.pantallaDeCasilla(zona, x, y), [zona, x, y]);
  await pagina.mouse.move(punto.x, punto.y);
  await pagina.mouse.click(punto.x, punto.y);
}

/** Modifica la partida guardada y recarga, evitando que el guardado al salir pise el cambio. */
async function modificarPartida(pagina, fn) {
  // Antes de salir de la página dejamos que terminen de cargar los modelos de la calle 3D: si se corta la
  // descarga al navegar, three.js lo apunta como error en la consola.
  await pagina.waitForFunction(() => {
    const v = window.laCalle?.vista();
    return v && (v.vista !== 'calle' || (v.en3d && v.modelos && v.personajes));
  }, null, { timeout: 20000 });
  await pagina.evaluate(fn);
  await pagina.evaluate(() => { Storage.prototype.setItem = () => {}; }); // la página vieja ya no puede guardar
  await pagina.goto('about:blank');
  await pagina.goto(URL);
}

// Servidor de desarrollo de Vite (resuelve «three» y sirve public/modelos).
const servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PUERTO), '--strictPort'],
  { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((listo, fallo) => {
  const t = setTimeout(() => fallo(new Error('Vite no arrancó')), 20000);
  servidor.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); listo(); } });
});

const errores = [];
const navegador = await chromium.launch();
try {
  const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESCALA });
  // El tutorial (js/ui/tutorial.js) queda saltado en estas pruebas para que su tarjeta no tape nada; se comprueba aparte.
  await contexto.addInitScript(() => {
    try { // about:blank no deja leer localStorage
      if (!localStorage.getItem('la-calle:tutorial')) localStorage.setItem('la-calle:tutorial', JSON.stringify({ paso: 6, saltado: true, completado: false }));
    } catch { /* sin almacén */ }
  });
  const pagina = await contexto.newPage();
  // «GL Driver Message … ReadPixels» lo emite el GPU por software del navegador headless al hacer capturas: no es del juego.
  pagina.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[${m.type()}] ${m.text()}`);
  });
  pagina.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));

  // 1. Partida nueva.
  await pagina.goto(URL);
  // Con Vite en frío la primera carga puede tardar: se espera a la bienvenida en vez de un tiempo fijo.
  await pagina.waitForFunction(() => /destartalado/.test(document.querySelector('#registro')?.textContent ?? ''), null, { timeout: 30000 });
  assert.equal(await pagina.textContent('#dinero'), '20,00');
  assert.match(await pagina.textContent('#registro'), /destartalado/);
  await pagina.screenshot({ path: 'capturas/1-inicio.png' });
  console.log('✔ partida nueva');

  // 1b. Tutorial del primer arranque (en otra partida nueva, para no tocar la de las pruebas siguientes).
  {
    const ct = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESCALA });
    const pt = await ct.newPage();
    pt.on('console', (m) => {
      if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[tutorial ${m.type()}] ${m.text()}`);
    });
    pt.on('pageerror', (e) => errores.push(`[pageerror tutorial] ${e.message}`));
    await pt.goto(URL);
    await pt.waitForFunction(() => /destartalado/.test(document.querySelector('#registro')?.textContent ?? ''), null, { timeout: 30000 });
    const tarjeta = pt.locator('#tutorial');
    assert.equal(await tarjeta.isVisible(), true, 'el tutorial aparece en una partida nueva');
    assert.match(await tarjeta.textContent(), /1\/6/);
    assert.match(await tarjeta.textContent(), /Coloca una mesa/);
    assert.equal(await pt.locator('#pestanas [data-pestana="mobiliario"].tut-resalte').count(), 1, 'se resalta la pestaña Tienda');
    await pt.screenshot({ path: 'capturas/10-tutorial.png' });
    // La partida nueva empieza con 20 monedas y la mesa puede costar más: damos algo de caja para que el paso no dependa del reloj.
    await modificarPartida(pt, () => {
      const d = JSON.parse(localStorage.getItem('la-calle:partida'));
      d.estado.locales[0].dinero = 100000;
      localStorage.setItem('la-calle:partida', JSON.stringify(d));
    });
    await pt.waitForSelector('#tutorial:not([hidden])');
    // Al recargar puede salir «Mientras no estabas» (según el reloj): es modal y taparía los clics.
    if (await pt.locator('#ausencia[open]').count()) await pt.keyboard.press('Escape');
    // Con la Tienda abierta el resaltado pasa al botón de la mesa.
    await pt.keyboard.press('1');
    await pt.waitForSelector('#contenido button[data-accion="elegirObjeto"][data-objeto="mesa_2"].tut-resalte');
    await pt.screenshot({ path: 'capturas/10b-tutorial-tienda.png' });
    // Completar el paso: comprar la mesa y colocarla en un hueco libre.
    // Clic directo (sin esperar a que el botón esté «estable»): si el panel se repinta justo entonces, Playwright reintenta sin fin.
    await pt.waitForFunction(() => document.querySelector('#contenido button[data-accion="elegirObjeto"][data-objeto="mesa_2"]:not([disabled])'));
    await pt.evaluate(() => document.querySelector('#contenido button[data-accion="elegirObjeto"][data-objeto="mesa_2"]').click());
    const sitio = await pt.evaluate(async () => {
      const { autocolocar } = await import('/js/sim/plano.js');
      return autocolocar(window.laCalle.estado().locales[0], 'mesa_2');
    });
    await pt.waitForFunction(() => window.laCalle.vista().en3d, null, { timeout: 20000 });
    await pt.waitForTimeout(800);
    await clicEnCasilla(pt, sitio.zona, sitio.x, sitio.y);
    await pt.waitForFunction(() => /2\/6/.test(document.querySelector('#tutorial')?.textContent ?? ''), null, { timeout: 5000 });
    assert.match(await tarjeta.textContent(), /Ajusta la carta/);
    assert.deepEqual(await pt.evaluate(() => JSON.parse(localStorage.getItem('la-calle:tutorial'))).then(({ paso, saltado, completado }) => ({ paso, saltado, completado })),
      { paso: 1, saltado: false, completado: false });
    // Recargar mantiene el estado.
    await pt.waitForTimeout(500);
    await pt.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await pt.reload();
    await pt.waitForSelector('#tutorial:not([hidden])');
    assert.match(await tarjeta.textContent(), /2\/6/);
    // Ocultar y volver con «Repetir tutorial» (Ajustes).
    await pt.click('#tutorial [data-tutorial="ocultar"]');
    assert.equal(await tarjeta.isVisible(), false);
    await pt.click('#abrir-ajustes');
    await pt.click('#repetir-tutorial');
    assert.equal(await tarjeta.isVisible(), true);
    assert.match(await tarjeta.textContent(), /2\/6/); // en marcha y oculto: solo se vuelve a mostrar
    // Saltar lo oculta, también tras recargar.
    await pt.click('#tutorial [data-tutorial="saltar"]');
    assert.equal(await tarjeta.isVisible(), false);
    assert.equal(await pt.locator('.tut-resalte').count(), 0, 'sin tutorial no hay resaltado');
    await pt.reload();
    await pt.waitForTimeout(800);
    assert.equal(await pt.locator('#tutorial').isVisible(), false);
    assert.equal((await pt.evaluate(() => JSON.parse(localStorage.getItem('la-calle:tutorial')))).saltado, true);
    // Repetir desde la pestaña Local lo reinicia en modo repaso (desde el paso 1).
    await pt.keyboard.press('5');
    await pt.click('#contenido [data-accion="repetirTutorial"]');
    assert.match(await tarjeta.textContent(), /1\/6/);
    await ct.close();
  }
  console.log('✔ tutorial: aparece, resalta, avanza, se oculta, se salta, se repite y recuerda su estado');

  // 2. Inyectar dinero y comprar una mesa.
  await modificarPartida(pagina, () => {
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    d.estado.locales[0].dinero = 10000000;
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pagina.waitForTimeout(800);
  const estadoDe = () => pagina.evaluate(() => window.laCalle.estado());
  // Fachada (pestaña 4).
  await pagina.keyboard.press('4');
  for (const id of ['toldo', 'rotulo', 'luces', 'escaparate']) await pagina.click(`button[data-accion="comprarMejora"][data-id="${id}"]`);
  assert.equal(await pagina.locator('.mejora[data-mejora="toldo"] .pip.lleno').count(), 1);
  await pagina.screenshot({ path: 'capturas/1a-mejoras.png' });
  console.log('✔ fachada');

  // La calle: seis locales, el tuyo marcado, y clic en la fachada de un vecino.
  await pagina.keyboard.press('6');
  assert.equal(await pagina.locator('.fila-local').count(), 6);
  assert.equal(await pagina.locator('.fila-local.tuyo').count(), 1);
  // La calle en 3D se carga aparte: esperamos a que esté lista (con los muebles CC0 de las terrazas).
  await pagina.waitForFunction(() => window.laCalle.vista().en3d && window.laCalle.vista().modelos, null, { timeout: 20000 });
  assert.equal(await pagina.isVisible('#calle3d'), true);
  assert.equal(await pagina.isVisible('#calle'), false);
  await pagina.waitForTimeout(800);
  const fachadaVecina = await pagina.evaluate(() => {
    const e = window.laCalle.estado();
    // el vecino visible más cercano al tuyo (dentro del encuadre de la calle)
    const r = document.getElementById('calle3d').getBoundingClientRect();
    const mio = window.laCalle.pantallaDeLocal(e.jugador);
    const vecinos = e.locales.map((_, k) => ({ indice: k, ...window.laCalle.pantallaDeLocal(k) }))
      .filter((v) => v.indice !== e.jugador && v.x > r.left + 60 && v.x < r.right - 60)
      .sort((a, b) => Math.abs(a.x - mio.x) - Math.abs(b.x - mio.x));
    return vecinos[0];
  });
  await pagina.keyboard.press('1');
  await pagina.mouse.click(fachadaVecina.x, fachadaVecina.y);
  assert.equal(await pagina.getAttribute('.fila-local.elegida', 'data-local'), String(fachadaVecina.indice));
  assert.equal(await pagina.getAttribute('[data-pestana="calle"]', 'aria-selected'), 'true');
  await pagina.screenshot({ path: 'capturas/1b-calle.png' });
  // Cámara de la calle: arrastrar la recorre (y no elige local), las flechas también, Z/X giran y la rueda acerca.
  const camara = () => pagina.evaluate(() => window.laCalle.vista());
  const c0 = await camara();
  const caja = await pagina.locator('#calle3d').boundingBox();
  await pagina.mouse.move(caja.x + caja.width * 0.6, caja.y + caja.height * 0.85);
  await pagina.mouse.down();
  await pagina.mouse.move(caja.x + caja.width * 0.3, caja.y + caja.height * 0.85, { steps: 6 });
  await pagina.mouse.up();
  await pagina.waitForTimeout(600);
  const c1 = await camara();
  assert.ok(c1.camaraX > c0.camaraX + 1, `arrastrar recorre la calle (${c0.camaraX} → ${c1.camaraX})`);
  assert.equal(await pagina.getAttribute('.fila-local.elegida', 'data-local'), String(fachadaVecina.indice));
  for (let i = 0; i < 30; i++) await pagina.keyboard.press('ArrowRight');
  await pagina.waitForTimeout(800);
  const c2 = await camara();
  assert.ok(Math.abs(c2.camaraX - c2.raiL.x1) < 0.3, `la cámara no se sale del raíl (${c2.camaraX} / ${c2.raiL.x1})`);
  await pagina.keyboard.press('x');
  await pagina.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await pagina.mouse.wheel(0, -300);
  await pagina.waitForTimeout(800);
  const c3 = await camara();
  assert.ok(c3.giro > c2.giro && c3.distancia < c2.distancia, 'Z/X giran y la rueda acerca');
  await pagina.screenshot({ path: 'capturas/1c-calle-girada.png' });
  // Elegir un local en la clasificación lleva la cámara hasta él.
  const jugador = await pagina.evaluate(() => window.laCalle.estado().jugador);
  await pagina.click(`.fila-local[data-local="${jugador}"]`);
  await pagina.waitForTimeout(900);
  const c4 = await camara();
  assert.ok(c4.camaraX < c3.camaraX, 'elegir tu local en la tabla centra la cámara en él');
  console.log('✔ la calle');

  // 2b. Evento de calle: la tarjeta del HUD (hoy y mañana), la sección «Evento de hoy» de la pestaña Calle y,
  // con lluvia (impuesta en la partida guardada), las gotas de la calle en 3D y el aviso en el registro.
  assert.equal(await pagina.isVisible('#evento-calle'), true, 'la tarjeta del evento está en el HUD');
  assert.match(await pagina.textContent('#evento-calle .evento-manana'), /^Mañana: /);
  assert.equal(await pagina.locator('#contenido .evento-hoy').count(), 1, 'sección «Evento de hoy» en la pestaña Calle');
  await modificarPartida(pagina, () => {
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    d.estado.barrio.evento = { ...d.estado.barrio.evento, id: 'lluvia', proximo: 'fiesta' };
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pagina.waitForFunction(() => /Lluvia/.test(document.querySelector('#evento-calle .evento-nombre')?.textContent ?? ''), null, { timeout: 20000 });
  assert.match(await pagina.textContent('#evento-calle .evento-manana'), /Fiesta del barrio/);
  assert.match(await pagina.textContent('#registro'), /Hoy en la calle: 🌧️ Lluvia/);
  await pagina.waitForFunction(() => window.laCalle.vista().en3d && window.laCalle.vista().ambiente?.lluvia > 0, null, { timeout: 20000 });
  await pagina.hover('#evento-calle');
  assert.match(await pagina.textContent('#evento-detalle'), /terraza/);
  await pagina.keyboard.press('6');
  assert.match(await pagina.textContent('#contenido .evento-hoy'), /Lluvia[\s\S]*Mañana:[\s\S]*Fiesta del barrio/);
  await pagina.waitForTimeout(500);
  await pagina.screenshot({ path: 'capturas/1d-evento-lluvia.png' });
  await pagina.keyboard.press('6'); // cierra la pestaña
  await pagina.mouse.move(5, 450);
  console.log('✔ evento de calle (tarjeta, pestaña Calle, registro y lluvia en 3D)');

  // 3. Editor del interior.
  await pagina.keyboard.press('1');
  await pagina.keyboard.press('e');
  // La vista 3D se carga aparte; esperamos a que esté lista y con los modelos CC0 cargados.
  await pagina.waitForFunction(() => window.laCalle.vista().en3d && window.laCalle.vista().modelos, null, { timeout: 20000 });
  assert.equal(await pagina.isVisible('#interior3d'), true);
  assert.equal(await pagina.isVisible('#calle'), false);
  assert.equal(await pagina.isVisible('#calle3d'), false);
  await pagina.waitForTimeout(300);
  await pagina.click('button[data-accion="elegirObjeto"][data-objeto="mesa_4"]');
  await clicEnCasilla(pagina, 'sala', 1, 2);
  let estado = await estadoDe();
  let mesa = estado.locales[0].plano.objetos.find((o) => o.tipo === 'mesa_4');
  assert.ok(mesa, 'mesa para cuatro colocada');
  assert.deepEqual([mesa.zona, mesa.x, mesa.y, mesa.rot], ['sala', 1, 2, 0]);
  // Colocar encima del pase falla y no cobra.
  await pagina.keyboard.press('Escape');
  await pagina.click('button[data-filtro="sala"]');
  await pagina.click('button[data-accion="elegirObjeto"][data-objeto="mesa_2"]');
  const dineroAntes = (await estadoDe()).locales[0].dinero;
  await clicEnCasilla(pagina, 'sala', 0, 0);
  await pagina.waitForTimeout(100);
  assert.match(await pagina.textContent('#aviso-flotante'), /libre/);
  // «No cobra»: puede subir si entre las dos lecturas paga un cliente, pero nunca bajar.
  assert.ok((await estadoDe()).locales[0].dinero >= dineroAntes, 'colocar encima del pase no cobra');
  await pagina.keyboard.press('Escape');
  // Seleccionar, girar y guardar.
  await clicEnCasilla(pagina, 'sala', 1, 2);
  assert.match(await pagina.textContent('#estado-edicion'), /Mesa para cuatro/);
  await pagina.keyboard.press('r');
  mesa = (await estadoDe()).locales[0].plano.objetos.find((o) => o.uid === mesa.uid);
  assert.equal(mesa.rot, 1);
  await pagina.keyboard.press('Delete');
  estado = await estadoDe();
  assert.equal(estado.locales[0].almacen.mesa_4, 1);
  // Volver a colocarla desde el almacén.
  await pagina.click('button[data-filtro="almacen"]');
  assert.match(await pagina.textContent('button[data-filtro="almacen"]'), /\(1\)/, 'el chip del almacén cuenta las piezas');
  await pagina.click('button[data-accion="colocarAlmacen"][data-objeto="mesa_4"]');
  await clicEnCasilla(pagina, 'sala', 0, 3);
  estado = await estadoDe();
  assert.equal(estado.locales[0].almacen.mesa_4, undefined);
  // Cocina y terraza.
  await pagina.click('button[data-filtro="cocina"]');
  await pagina.click('button[data-accion="elegirObjeto"][data-objeto="freidora"]');
  await clicEnCasilla(pagina, 'cocina', 2, 0);
  await pagina.keyboard.press('Escape');
  await pagina.click('button[data-filtro="obras"]');
  await pagina.click('button[data-accion="comprarMejora"][data-id="terraza"]');
  await pagina.click('button[data-filtro="terraza"]');
  await pagina.click('button[data-accion="elegirObjeto"][data-objeto="mesa_terraza"]');
  await clicEnCasilla(pagina, 'terraza', 0, 0);
  await pagina.keyboard.press('Escape');
  await pagina.click('button[data-filtro="decoracion"]');
  await pagina.click('button[data-accion="elegirObjeto"][data-objeto="planta"]');
  await clicEnCasilla(pagina, 'sala', 5, 3);
  await pagina.keyboard.press('Escape');
  estado = await estadoDe();
  const tipos = estado.locales[0].plano.objetos.map((o) => o.tipo);
  for (const t of ['freidora', 'mesa_terraza', 'planta']) assert.ok(tipos.includes(t), t);
  // Mejorar un mueble: se elige la planta, se ve su nivel (★☆☆) y el botón «Mejorar (nivel 2 · coste)».
  await clicEnCasilla(pagina, 'sala', 5, 3);
  assert.match(await pagina.textContent('#estado-edicion'), /Planta/);
  assert.equal(await pagina.textContent('#estado-edicion .nivel-mueble'), '★☆☆');
  const botonMejorar = pagina.locator('#estado-edicion button[data-edicion="mejorar"]');
  assert.match(await botonMejorar.textContent(), /Mejorar \(nivel 2 · 🪙 45,00\)/);
  const planta = estado.locales[0].plano.objetos.find((o) => o.tipo === 'planta');
  const dineroMejora = (await estadoDe()).locales[0].dinero;
  await botonMejorar.click();
  await pagina.waitForTimeout(200);
  estado = await estadoDe();
  assert.equal(estado.locales[0].plano.objetos.find((o) => o.uid === planta.uid).nivel, 2);
  assert.ok(estado.locales[0].dinero < dineroMejora, 'mejorar cobra (45 monedas: más de lo que entra en un intervalo)');
  assert.equal(await pagina.textContent('#estado-edicion .nivel-mueble'), '★★☆');
  assert.match(await pagina.textContent('#estado-edicion'), /\+0,45 ambiente/);
  assert.equal(await botonMejorar.isDisabled(), true, 'el bar no deja pasar del nivel 2');
  assert.match(await botonMejorar.textContent(), /categoría/);
  assert.match(await pagina.textContent('#registro'), /Has mejorado: planta \(nivel 2\)/);
  await pagina.waitForFunction(() => window.laCalle.vista().estrellas === 1, null, { timeout: 3000 });
  await pagina.screenshot({ path: 'capturas/2c-mueble-mejorado.png' });
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(1500);
  await pagina.screenshot({ path: 'capturas/2-interior.png' });
  // Cámara: girar con X y Z, acercar con la rueda, y cambiar la calidad (se guarda aparte de la partida).
  await pagina.keyboard.press('x');
  await pagina.waitForTimeout(400);
  assert.equal((await pagina.evaluate(() => window.laCalle.vista())).giro, 1);
  await pagina.screenshot({ path: 'capturas/2b-interior-girado.png' });
  await pagina.keyboard.press('z');
  const centroLienzo = await pagina.evaluate(() => { const r = document.getElementById('interior3d').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await pagina.mouse.move(centroLienzo.x, centroLienzo.y);
  await pagina.mouse.wheel(0, -400);
  await pagina.waitForTimeout(200);
  assert.ok((await pagina.evaluate(() => window.laCalle.vista())).zoom > 1.2, 'la rueda acerca');
  await pagina.mouse.wheel(0, 2000);
  // La calidad está en Ajustes (⚙️).
  await pagina.click('#abrir-ajustes');
  await pagina.selectOption('#calidad', 'alta');
  await pagina.waitForTimeout(500);
  assert.equal(await pagina.evaluate(() => localStorage.getItem('la-calle:calidad')), 'alta');
  await pagina.selectOption('#calidad', 'media');
  await pagina.keyboard.press('e'); // con Ajustes abierto, las teclas del juego no hacen nada
  assert.equal((await pagina.evaluate(() => window.laCalle.vista())).vista, 'interior');
  await pagina.click('#ajustes form button');
  assert.equal(await pagina.isVisible('#ajustes'), false);
  // La barra de abajo: la misma tecla cierra el menú, y Esc también.
  assert.equal(await pagina.isVisible('#ventana'), true);
  await pagina.keyboard.press('1');
  assert.equal(await pagina.isVisible('#ventana'), false);
  await pagina.click('[data-pestana="mobiliario"]');
  assert.equal(await pagina.isVisible('#ventana'), true);
  await pagina.click('button[data-filtro="sala"]');
  assert.equal(await pagina.locator('.articulo img[src$="miniaturas/mesa_4.png"]').count(), 1);
  assert.ok(await pagina.evaluate(() => [...document.querySelectorAll('.articulo img')].every((i) => i.complete && i.naturalWidth === 256)),
    'las fotos del catálogo cargan');
  await pagina.screenshot({ path: 'capturas/2c-catalogo.png' });
  // Filtros de la Tienda: solo se ve la categoría elegida.
  assert.match(await pagina.textContent('#ventana-titulo'), /Tienda/);
  const hay = (sel) => pagina.locator(sel).count();
  const pulsado = (f) => pagina.getAttribute(`button[data-filtro="${f}"]`, 'aria-pressed');
  await pagina.click('button[data-filtro="sala"]');
  assert.equal(await pulsado('sala'), 'true');
  assert.equal(await hay('.articulo[data-objeto="mesa_4"]'), 1);
  assert.equal(await hay('.articulo[data-objeto="fogon"]'), 0, 'el fogón no está en Sala');
  assert.equal(await hay('.articulo[data-objeto="planta"]'), 0, 'la planta es decoración, no sala');
  await pagina.click('button[data-filtro="cocina"]');
  assert.equal(await pulsado('sala'), 'false');
  assert.equal(await hay('.articulo[data-objeto="fogon"]'), 1);
  assert.equal(await hay('.articulo[data-objeto="mesa_4"]'), 0);
  await pagina.click('button[data-filtro="decoracion"]');
  assert.equal(await hay('.articulo[data-objeto="planta"]'), 1);
  assert.equal(await hay('.articulo[data-objeto="maceta"]'), 1);
  assert.equal(await hay('.articulo[data-objeto="mesa_2"]'), 0);
  await pagina.click('button[data-filtro="obras"]');
  assert.equal(await hay('button[data-accion="comprarMejora"]') > 0, true);
  assert.equal(await hay('.articulo'), 0, 'Obras no muestra muebles');
  await pagina.click('button[data-filtro="estilo"]');
  assert.equal(await hay('.estilos'), 1);
  assert.equal(await hay('.estilos button:not([disabled])'), 0, 'el estilo ya no se compra: se elige al traspasar');
  await pagina.click('button[data-filtro="todo"]');
  assert.equal(await hay('.articulo[data-objeto]'), await pagina.evaluate(async () => (await import('/js/sim/datos/objetos.js')).IDS_OBJETOS.length));
  assert.equal(await hay('button[data-accion="comprarMejora"]'), 0, 'Todo no muestra mejoras');
  // Con teclado: el chip tiene el foco y Intro lo activa.
  await pagina.focus('button[data-filtro="terraza"]');
  await pagina.keyboard.press('Enter');
  assert.equal(await pulsado('terraza'), 'true');
  assert.equal(await pagina.evaluate(() => document.activeElement?.dataset?.filtro), 'terraza');
  await pagina.screenshot({ path: 'capturas/2d-tienda.png' });
  await pagina.click('button[data-filtro="sala"]');
  await pagina.keyboard.press('Escape');
  assert.equal(await pagina.isVisible('#ventana'), false);
  await pagina.keyboard.press('e');
  console.log('✔ editor del interior (3D)');

  // 4. Precio válido y no válido.
  await pagina.keyboard.press('3');
  await pagina.fill('input[data-precio="bocadillo_tortilla"]', '5.2');
  await pagina.keyboard.press('Tab');
  estado = await estadoDe();
  assert.equal(estado.locales[0].platos.bocadillo_tortilla.precio, 520);
  await pagina.fill('input[data-precio="bocadillo_tortilla"]', '-3');
  await pagina.keyboard.press('Tab');
  await pagina.waitForTimeout(100);
  assert.match(await pagina.textContent('#aviso-flotante'), /precio/i);
  estado = await estadoDe();
  assert.equal(estado.locales[0].platos.bocadillo_tortilla.precio, 520);
  console.log('✔ precios');

  // Investigar una receta (la freidora ya está colocada).
  await pagina.click('button[data-accion="investigarPlato"][data-id="croquetas_caseras"]');
  estado = await estadoDe();
  assert.equal(estado.locales[0].platos.croquetas_caseras.desbloqueado, true);
  await pagina.screenshot({ path: 'capturas/3-menu.png' });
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
  assert.match(textoAusencia, /Sin ti el servicio rinde menos/, 'explica que sin ti se gana menos');
  assert.ok(await pagina.locator('#ausencia-destacados li').count() > 0, 'momentos destacados al volver');
  assert.match(await pagina.textContent('#ausencia-destacados'), /mejor hora/);
  assert.match(await pagina.textContent('#ausencia-destacados'), /Misiones diarias/);
  await pagina.screenshot({ path: 'capturas/4-ausencia.png' });
  await pagina.click('#ausencia button');
  console.log('✔ progreso sin conexión');

  // 6. Ver avanzar la simulación en directo.
  const antes = (await pagina.evaluate(() => window.laCalle.estado())).intervalo;
  await pagina.waitForTimeout(7000);
  const despues = (await pagina.evaluate(() => window.laCalle.estado())).intervalo;
  assert.ok(despues > antes, 'la simulación avanza en directo');
  await pagina.keyboard.press('5');
  await pagina.screenshot({ path: 'capturas/5-local.png' });
  console.log('✔ simulación en directo');

  // 6a. Misiones diarias: la tarjeta sale en Misiones y reclamar una cumplida suma monedas.
  await modificarPartida(pagina, () => {
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    const diaria = d.estado.locales[0].diaria;
    for (const m of diaria.misiones) m.reclamada = false;
    diaria.misiones[0].hecha = true; // la fácil, cumplida y sin reclamar
    diaria.bonus = false;
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
    Storage.prototype.setItem = () => {}; // en la misma llamada: que el guardado periódico no lo pise
  });
  await pagina.waitForSelector('#categoria-local');
  await pagina.waitForSelector('.dock [data-pestana="misiones"] .punto-aviso', { timeout: 5000 }); // algo por reclamar: punto en Misiones
  await pagina.click('[data-pestana="misiones"]');
  await pagina.waitForSelector('.tarjeta-diarias');
  assert.equal(await pagina.locator('.tarjeta-diarias .diaria[data-diaria^="d"]').count(), 3, 'tres misiones diarias');
  assert.match(await pagina.textContent('.tarjeta-diarias'), /Racha|racha/);
  assert.equal(await pagina.isDisabled('button[data-accion="reclamarDiaria"][data-id="d0"]'), false,
    `la fácil se puede reclamar: ${JSON.stringify((await estadoDe()).locales[0].diaria)}`);
  const premioDiaria = await pagina.evaluate(async () => {
    const { premioDiaria } = await import('/js/sim/diarias.js');
    return premioDiaria(window.laCalle.estado().locales[0], 'facil');
  });
  await pagina.screenshot({ path: 'capturas/9-diarias.png' });
  const dineroAntesDiaria = (await estadoDe()).locales[0].dinero;
  await pagina.click('button[data-accion="reclamarDiaria"][data-id="d0"]');
  estado = await estadoDe();
  assert.equal(estado.locales[0].diaria.misiones[0].reclamada, true, 'la misión queda reclamada');
  // Entre medias puede pasar un intervalo (sueldos o ventas): basta con que suba más o menos el premio.
  assert.ok(estado.locales[0].dinero - dineroAntesDiaria >= premioDiaria / 2, `reclamar suma monedas (${dineroAntesDiaria} → ${estado.locales[0].dinero}, premio ${premioDiaria})`);
  assert.match(await pagina.textContent('#registro'), /premio de una misión diaria/);
  assert.equal(await pagina.locator('.diaria[data-diaria="d0"] .etiqueta.reclamada').count(), 1);
  await pagina.keyboard.press('Escape');
  console.log('✔ misiones diarias');

  // 6c. Opiniones: reseñas de los clientes, nota media, diagnóstico con barras y consejo según la queja principal.
  await modificarPartida(pagina, () => {
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    const o = d.estado.locales[0].opiniones;
    const i = d.estado.intervalo - 1;
    const r = (causa, estrellas, k) => ({ intervalo: i, estrellas, causa, frase: k, autor: k });
    o.resenas = [r('espera', 2, 0), r('espera', 1, 1), r('espera', 2, 2), r('precio', 2, 3), r('todoBien', 5, 4), r('gracia', 4, 5)];
    o.causas = { precio: 1, espera: 3, agobio: 0, calidad: 0, limpieza: 0, gracia: 1, todoBien: 1 };
    o.total = 6;
    o.sumaEstrellas = 16;
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
    Storage.prototype.setItem = () => {};
  });
  await pagina.waitForSelector('#categoria-local');
  const teclaOpiniones = await pagina.textContent('[data-pestana="opiniones"] kbd');
  assert.equal(Number(teclaOpiniones), Number(await pagina.textContent('#teclas-pestanas')), 'Opiniones va en la última tecla');
  assert.equal(await pagina.textContent('[data-pestana="misiones"] kbd'), '7', 'Misiones sigue en el 7');
  await pagina.keyboard.press(teclaOpiniones);
  await pagina.waitForSelector('.opiniones-resumen');
  assert.equal(await pagina.textContent('#ventana-titulo'), 'Opiniones');
  assert.ok(await pagina.locator('.resenas .resena').count() >= 6, 'lista de reseñas recientes');
  assert.equal(await pagina.locator('.diagnostico .barra-causa').count(), 5, 'barras de precio, espera, agobio, calidad y limpieza');
  assert.equal(await pagina.getAttribute('.consejo', 'data-dominante'), 'espera');
  assert.match(await pagina.textContent('.consejo'), /espera/);
  assert.match(await pagina.textContent('.nota-media'), /reseñas/);
  assert.match(await pagina.textContent('.resenas'), /★/);
  await pagina.screenshot({ path: 'capturas/9b-opiniones.png' });
  await pagina.keyboard.press(teclaOpiniones); // la misma tecla la cierra
  assert.equal(await pagina.isHidden('#ventana'), true);
  console.log('✔ opiniones');

  // 6b. Misiones y categorías: seis misiones sin cumplir, cumplirlas, traspasar el local y ver el cambio.
  const misionesDe = () => pagina.evaluate(async () => {
    const { progresoMisiones } = await import('/js/sim/misiones.js');
    return progresoMisiones(window.laCalle.estado().locales[0]);
  });
  const pendientes = await misionesDe();
  await pagina.click('[data-pestana="misiones"]');
  assert.equal(await pagina.locator('.mision').count(), pendientes.length, 'una fila por misión');
  assert.equal(await pagina.locator('.mision').count(), 6, 'el bar de barrio tiene 6 misiones');
  assert.match(await pagina.textContent('.categoria-actual'), /Bar de barrio/);
  assert.equal(await pagina.locator('.recorrido .paso').count(), 5);
  assert.equal(await pagina.isDisabled('button[data-accion="traspasar"]'), true, 'sin misiones cumplidas no se puede traspasar');
  assert.match(await pagina.textContent('#categoria-local'), /Bar de barrio/);
  // Cumplimos todas las misiones en la partida guardada (sin depender de cifras concretas).
  await modificarPartida(pagina, async () => {
    const { progresoMisiones } = await import('/js/sim/misiones.js');
    const { CATEGORIAS } = await import('/js/sim/datos/categorias.js');
    const { MEJORAS, IDS_MEJORAS } = await import('/js/sim/datos/mejoras.js');
    const { autocolocar, insertarObjeto } = await import('/js/sim/plano.js');
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    const l = d.estado.locales[0];
    for (const id of IDS_MEJORAS) l.niveles[id] = MEJORAS[id].max; // más obras = más sitio para mesas
    for (const p of Object.values(l.platos)) p.desbloqueado = true;
    l.fama = 5;
    // Los premios diarios, ya cobrados: así el punto de aviso de Misiones depende solo del traspaso.
    for (const m of l.diaria.misiones) m.reclamada = true;
    l.diaria.bonus = true;
    for (const m of CATEGORIAS[l.categoria].misiones) {
      if (m.tipo === 'clientesDia') l.records.mejorDiaClientes = Math.max(l.records.mejorDiaClientes, m.valor);
      if (m.tipo === 'ingresosDia') l.records.mejorDiaIngresos = Math.max(l.records.mejorDiaIngresos, m.valor);
      if (m.tipo === 'clientesTotales') l.stats.clientesTotales = Math.max(l.stats.clientesTotales, m.valor);
      if (m.tipo === 'objetos') {
        for (let i = 0; i < m.valor; i++) {
          const p = autocolocar(l, m.objeto);
          if (p) { insertarObjeto(l, m.objeto, p.zona, p.x, p.y, p.rot); l.poseidos[m.objeto] = (l.poseidos[m.objeto] ?? 0) + 1; }
        }
      }
    }
    for (let i = 0; i < 40 && !progresoMisiones(l).every((m) => m.hecha); i++) { // plazas: mesas hasta llegar
      const p = autocolocar(l, 'mesa_4');
      if (p) { insertarObjeto(l, 'mesa_4', p.zona, p.x, p.y, p.rot); l.poseidos.mesa_4 = (l.poseidos.mesa_4 ?? 0) + 1; }
    }
    if (!progresoMisiones(l).every((m) => m.hecha)) throw new Error(`no se pudieron cumplir las misiones: ${JSON.stringify(progresoMisiones(l))}`);
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pagina.waitForSelector('#categoria-local');
  await pagina.click('[data-pestana="misiones"]');
  assert.equal(await pagina.locator('.mision.hecha').count(), 6, 'las seis misiones salen cumplidas');
  assert.equal(await pagina.isDisabled('button[data-accion="traspasar"]'), false, 'con todas cumplidas se puede traspasar');
  assert.equal(await pagina.locator('.dock [data-pestana="misiones"] .punto-aviso').count(), 1, 'punto de aviso en la pestaña Misiones');
  assert.match(await pagina.textContent('button[data-accion="traspasar"]'), /Casa de comidas/);
  await pagina.waitForTimeout(500);
  await pagina.screenshot({ path: 'capturas/10-misiones.png' });
  await pagina.click('button[data-accion="traspasar"]');
  await pagina.waitForSelector('#traspaso[open]');
  assert.match(await pagina.textContent('#traspaso'), /Empiezas de cero/);
  await pagina.screenshot({ path: 'capturas/10b-traspaso.png' });
  await pagina.click('#traspaso button[value="cancelar"]'); // cancelar no cambia nada
  assert.equal((await estadoDe()).locales[0].categoria, 0);
  await pagina.click('button[data-accion="traspasar"]');
  assert.equal(await pagina.locator('#traspaso input[name="estilo"]').count() > 1, true, 'el traspaso deja elegir el estilo');
  await pagina.check('#traspaso input[name="estilo"][value="japones"]');
  await pagina.click('#traspaso button[value="confirmar"]');
  await pagina.waitForFunction(() => /Casa de comidas/.test(document.querySelector('#categoria-local')?.textContent ?? ''), null, { timeout: 5000 });
  estado = await estadoDe();
  assert.equal(estado.locales[0].categoria, 1);
  assert.equal(estado.locales[0].estilo, 'japones', 'el estilo elegido al traspasar se aplica');
  assert.equal(estado.locales[0].historial.length, 1);
  assert.match(await pagina.textContent('#registro'), /Enhorabuena/);
  assert.equal(await pagina.locator('.mision.hecha').count() < 6, true, 'el local nuevo empieza sin misiones cumplidas');
  assert.equal(await pagina.locator('.dock [data-pestana="misiones"] .punto-aviso').count(), 0);
  await pagina.screenshot({ path: 'capturas/10c-misiones-casa.png' });
  // La calle y el interior se dibujan con la categoría nueva.
  await pagina.keyboard.press('6');
  assert.match(await pagina.textContent('.fila-local'), /Casa de comidas|Bar de barrio/); // la lista muestra la categoría
  assert.match(await pagina.textContent('.fila-local.tuyo'), /Casa de comidas/);
  assert.equal(await pagina.locator('.fila-local').first().getAttribute('data-local'), String(estado.jugador), 'el local de más categoría va primero');
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(1200);
  await pagina.screenshot({ path: 'capturas/10d-calle-categoria.png' });
  await pagina.keyboard.press('e');
  await pagina.waitForFunction(() => window.laCalle.vista().vista === 'interior' && window.laCalle.vista().en3d && window.laCalle.vista().modelos, null, { timeout: 20000 });
  await pagina.waitForTimeout(800);
  await pagina.screenshot({ path: 'capturas/10e-interior-categoria.png' });
  await pagina.keyboard.press('e');
  console.log('✔ misiones y categorías');

  // 7. Partida guardada corrupta: se empieza de cero sin errores.
  await modificarPartida(pagina, () => localStorage.setItem('la-calle:partida', '{roto'));
  await pagina.waitForFunction(() => /destartalado/.test(document.querySelector('#registro')?.textContent ?? ''), null, { timeout: 15000 });
  // Partida nueva: empieza con 20 monedas (si justo acaba un intervalo puede haber cobrado a algún cliente).
  const inicial = await estadoDe();
  assert.ok(inicial.locales[0].dinero >= 2000 && inicial.locales[0].dinero < 2600, `dinero de partida nueva (${inicial.locales[0].dinero})`);
  assert.equal(inicial.locales[0].niveles.toldo, 0);
  console.log('✔ partida corrupta');
  await contexto.close(); // cada página pinta la calle en 3D sin parar: cerramos las que ya no se usan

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
    Object.assign(d.estado.locales[0].niveles, { toldo: 3, rotulo: 5, luces: 4, escaparate: 1, manteles: 1 });
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pn.waitForFunction(() => window.laCalle.vista().en3d && window.laCalle.vista().modelos, null, { timeout: 20000 });
  await pn.waitForTimeout(6000);
  await pn.screenshot({ path: 'capturas/6-noche.png' });
  await pn.keyboard.press('e');
  await pn.waitForFunction(() => window.laCalle.vista().en3d && window.laCalle.vista().modelos, null, { timeout: 20000 });
  await pn.waitForTimeout(800);
  await pn.screenshot({ path: 'capturas/6b-noche-interior.png' });
  await noche.close();
  // Mediodía con el local montado: interior lleno de comensales.
  const mediodia = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESCALA });
  await mediodia.addInitScript(() => {
    const EPOCA = Date.UTC(2026, 0, 1);
    const real = Date.now.bind(Date);
    const desfase = (() => { const t = real(); const dia = Math.floor((t - EPOCA) / 1800000); return EPOCA + dia * 1800000 + 13.9 / 24 * 1800000 - t; })();
    Date.now = () => real() + desfase;
  });
  const pd = await mediodia.newPage();
  pd.on('pageerror', (e) => errores.push(`[pageerror mediodía] ${e.message}`));
  await pd.goto(URL);
  await pd.waitForTimeout(500);
  await modificarPartida(pd, async () => {
    const { autocolocar, insertarObjeto } = await import('/js/sim/plano.js');
    const d = JSON.parse(localStorage.getItem('la-calle:partida'));
    const l = d.estado.locales[0];
    Object.assign(l.niveles, { ampliacion: 3, terraza: 1, camarero: 3, cocinero: 2, friegaplatos: 1, manteles: 1, toldo: 2, rotulo: 3 });
    l.estilo = 'rustico';
    for (const tipo of ['mesa_4', 'mesa_4', 'mesa_6', 'mesa_2', 'mesa_2', 'barra', 'planta', 'lampara', 'vitrina', 'planta',
      'fogon', 'fogon', 'horno', 'camara', 'fregadero', 'mesa_terraza', 'mesa_terraza', 'maceta']) {
      const p = autocolocar(l, tipo);
      if (p) insertarObjeto(l, tipo, p.zona, p.x, p.y, p.rot);
    }
    localStorage.setItem('la-calle:partida', JSON.stringify(d));
  });
  await pd.keyboard.press('e');
  await pd.waitForFunction(() => window.laCalle.vista().en3d && window.laCalle.vista().modelos, null, { timeout: 20000 });
  // Ciclo de servicio: durante unos segundos se apunta por qué estados pasan las mesas y qué hacen los camareros.
  const visto = { mesas: new Set(), camareros: new Set(), andando: 0, cocinando: 0, barraVarias: 0 };
  for (let i = 0; i < 56; i++) {
    const s = await pd.evaluate(() => window.laCalle.vista().servicio);
    if (s) {
      for (const e of Object.keys(s.mesas)) visto.mesas.add(e);
      for (const c of s.camareros) visto.camareros.add(c);
      // En la barra cada taburete es un puesto: se cuentan los instantes con clientes en fases distintas.
      if (new Set((s.barra ?? []).filter((e) => e !== 'libre')).size >= 2) visto.barraVarias++;
      visto.andando = Math.max(visto.andando, s.andando);
      visto.cocinando = Math.max(visto.cocinando, s.cocinando);
    }
    await pd.waitForTimeout(250);
  }
  const resumen = JSON.stringify({ mesas: [...visto.mesas], camareros: [...visto.camareros], andando: visto.andando, cocinando: visto.cocinando });
  // Depende del azar qué fases se ven en 14 s; al menos tres distintas, camareros trabajando y la cocina en marcha.
  const fases = ['llegando', 'carta', 'llamando', 'pidiendo', 'esperando', 'comiendo', 'sucia'].filter((e) => visto.mesas.has(e));
  assert.ok(fases.length >= 3, `fases del servicio: ${resumen}`);
  assert.ok(['servir', 'nota', 'limpiar'].some((t) => visto.camareros.has(t)), `camareros trabajando: ${resumen}`);
  assert.ok(visto.cocinando > 0, `cocina en marcha: ${resumen}`);
  assert.ok(visto.barraVarias > 0, `taburetes de la barra en fases distintas a la vez: ${resumen}`);
  console.log('✔ ciclo de servicio', resumen);
  await pd.screenshot({ path: 'capturas/8-interior-mediodia.png' });
  await pd.keyboard.press('e');
  await pd.waitForTimeout(2500);
  await pd.screenshot({ path: 'capturas/9-calle-mediodia.png' });
  await mediodia.close();

  const movil = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: ESCALA, isMobile: true });
  const pm = await movil.newPage();
  pm.on('pageerror', (e) => errores.push(`[pageerror móvil] ${e.message}`));
  await pm.goto(URL);
  await pm.waitForTimeout(1000);
  await pm.screenshot({ path: 'capturas/7-movil.png', fullPage: true });
  console.log('✔ noche y móvil');

  // Sonido: botón de silencio (y tecla M), ajuste guardado en la-calle:sonido y recuperado al recargar.
  const sn = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
  const ps = await sn.newPage();
  ps.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[sonido ${m.type()}] ${m.text()}`); });
  ps.on('pageerror', (e) => errores.push(`[pageerror sonido] ${e.message}`));
  await ps.goto(URL);
  await ps.waitForSelector('#sonido-boton');
  assert.equal(await ps.getAttribute('#sonido-boton', 'aria-pressed'), 'false', 'el sonido empieza activado');
  await ps.click('#sonido-boton');
  assert.equal(await ps.getAttribute('#sonido-boton', 'aria-pressed'), 'true', 'el botón silencia');
  assert.equal(JSON.parse(await ps.evaluate(() => localStorage.getItem('la-calle:sonido'))).silencio, true, 'el silencio se guarda');
  await ps.keyboard.press('m');
  assert.equal(await ps.getAttribute('#sonido-boton', 'aria-pressed'), 'false', 'la tecla M lo reactiva');
  await ps.click('#sonido-boton');
  await ps.evaluate(() => { document.querySelector('#vol-musica').value = 20; document.querySelector('#vol-musica').dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(JSON.parse(await ps.evaluate(() => localStorage.getItem('la-calle:sonido'))).musica, 0.2, 'el volumen se guarda');
  await ps.evaluate(() => { Storage.prototype.setItem = () => {}; }); // el guardado de la partida al salir no pisa nada
  await ps.reload();
  await ps.waitForSelector('#sonido-boton');
  assert.equal(await ps.getAttribute('#sonido-boton', 'aria-pressed'), 'true', 'el silencio persiste al recargar');
  assert.equal(await ps.inputValue('#vol-musica'), '20', 'el volumen persiste al recargar');
  await ps.waitForTimeout(500);
  await sn.close();
  console.log('✔ sonido: botón, tecla M y ajustes guardados');

  assert.deepEqual(errores, [], 'sin errores en la consola');
  console.log('✔ consola sin errores');
} catch (e) {
  console.error('✘', e.message, e.actual !== undefined ? `(salió ${JSON.stringify(e.actual)}, se esperaba ${JSON.stringify(e.expected)})` : '', e.stack?.split('\n')[1] ?? '');
  if (errores.length) console.error(errores.join('\n'));
  process.exitCode = 1;
} finally {
  await navegador.close();
  servidor.kill();
}
