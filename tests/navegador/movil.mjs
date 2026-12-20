// Comprobación en móvil (Chromium con pantalla táctil emulada): filtros de la Tienda en cada categoría, hoja inferior,
// pellizco para hacer zoom en la calle y en el interior, diálogos que caben, detección del dispositivo y override de
// controles, colocar/girar/mover/guardar/vender muebles solo con toques y consola limpia.
// Uso: node tests/navegador/movil.mjs   (lo lanza también npm run navegador; PUERTO_MOVIL cambia el puerto)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { comprobarColocacion } from '../../js/sim/plano.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PUERTO = Number(process.env.PUERTO_MOVIL || 5197);
const URL = `http://localhost:${PUERTO}/index.html`;
mkdirSync('capturas', { recursive: true });

const MOVILES = {
  'iPhone 13 (390×844)': { ...devices['iPhone 13'] },
  'Android pequeño (360×740)': { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 5'].userAgent },
};
const HORIZONTAL = { viewport: { width: 740, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 5'].userAgent };

const servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PUERTO), '--strictPort'],
  { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((listo, fallo) => {
  const t = setTimeout(() => fallo(new Error('Vite no arrancó')), 20000);
  servidor.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); listo(); } });
});

const errores = [];
const navegador = await chromium.launch();

async function nuevaPagina(perfil) {
  const contexto = await navegador.newContext(perfil);
  await contexto.addInitScript(() => {
    try {
      if (!localStorage.getItem('la-calle:tutorial')) localStorage.setItem('la-calle:tutorial', JSON.stringify({ paso: 6, saltado: true, completado: false }));
    } catch { /* about:blank */ }
  });
  const pagina = await contexto.newPage();
  pagina.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[${m.type()}] ${m.text()}`);
  });
  pagina.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));
  await pagina.goto(URL);
  await pagina.waitForFunction(() => window.laCalle?.vista().en3d && window.laCalle.vista().modelos && window.laCalle.vista().personajes, null, { timeout: 40000 });
  return { contexto, pagina };
}

/** Cambia la partida guardada y recarga. Antes se bloquea el guardado de la página vieja (si no, su autoguardado pisa el cambio). */
async function modificarPartida(pagina, fn, arg) {
  await pagina.evaluate(([cuerpo, dato]) => {
    const guardar = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {};
    const almacen = { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => guardar.call(localStorage, k, v) };
    return new Function('almacen', 'arg', `return (${cuerpo})(almacen, arg)`)(almacen, dato);
  }, [fn.toString(), arg]);
  await pagina.goto('about:blank');
  await pagina.goto(URL);
  await pagina.waitForFunction(() => window.laCalle?.vista().en3d && window.laCalle.vista().modelos && window.laCalle.vista().personajes, null, { timeout: 40000 });
}

/** Pellizco con dos dedos (Input.dispatchTouchEvent): de la separación `d0` a la `d1` alrededor de (cx, cy). */
async function pellizcar(pagina, cx, cy, d0, d1) {
  const cdp = await pagina.context().newCDPSession(pagina);
  const dedos = (d) => [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos(d0) });
  const pasos = 8;
  for (let i = 1; i <= pasos; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: dedos(d0 + ((d1 - d0) * i) / pasos) });
    await pagina.waitForTimeout(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await pagina.waitForTimeout(600); // la cámara de la calle se acerca con suavizado
}

/** Arrastre con un dedo de (x0, y0) a (x1, y1). */
async function arrastrarDedo(pagina, x0, y0, x1, y1) {
  const cdp = await pagina.context().newCDPSession(pagina);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8, id: 1 }] });
    await pagina.waitForTimeout(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await pagina.waitForTimeout(600);
}

const vistaDe = (pagina) => pagina.evaluate(() => window.laCalle.vista());
const rect = (pagina, sel) => pagina.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, sel);
const solapan = (a, b) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;

try {
  for (const [nombre, perfil] of process.env.SOLO_NUEVO ? [] : Object.entries(MOVILES)) { // SOLO_NUEVO=1: salta lo anterior (para repetir solo dispositivo/edición)
    const corto = nombre.startsWith('iPhone') ? 'iphone' : 'android';
    const { contexto, pagina } = await nuevaPagina(perfil);
    const ancho = perfil.viewport.width, alto = perfil.viewport.height;

    // El HUD y la barra de abajo caben en la pantalla y la página no se desplaza.
    const hud = await pagina.evaluate(() => ({
      desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hijos: [...document.querySelectorAll('#barra > *, #barra .recurso, #barra .boton-redondo')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().right),
      dock: document.querySelector('#pestanas').getBoundingClientRect().right,
    }));
    assert.equal(hud.desborde, 0, `${nombre}: la página no debe desbordarse en horizontal`);
    assert.ok(Math.max(...hud.hijos) <= ancho + 0.5, `${nombre}: el HUD cabe en ${ancho}px (llega a ${Math.max(...hud.hijos)})`);
    assert.ok(hud.dock <= ancho + 0.5, `${nombre}: la barra de pestañas cabe`);
    await pagina.screenshot({ path: `capturas/movil-${corto}-0-calle.png` });
    console.log(`✔ ${nombre}: HUD y barra de pestañas caben`);

    // Filtros de la Tienda con cada categoría del local (0–4), con y sin Almacén.
    for (let cat = 0; cat <= 4; cat++) {
      await modificarPartida(pagina, (almacen, c) => {
        const d = JSON.parse(almacen.getItem('la-calle:partida'));
        d.estado.locales[0].categoria = c;
        d.estado.locales[0].almacen = c % 2 === 0 ? { mesa_4: 2 } : {}; // con Almacén aparece el noveno chip
        almacen.setItem('la-calle:partida', JSON.stringify(d));
      }, cat);
      await pagina.tap('[data-pestana="mobiliario"]');
      await pagina.waitForSelector('.filtros .chip.filtro');
      const total = await pagina.locator('.filtros .chip.filtro').count();
      assert.equal(total, cat % 2 === 0 ? 9 : 8, `categoría ${cat}: número de filtros`);
      const ids = await pagina.$$eval('.filtros .chip.filtro', (cs) => cs.map((c) => c.dataset.filtro));
      for (const id of ids) {
        const chip = pagina.locator(`.chip.filtro[data-filtro="${id}"]`);
        const medida = await pagina.evaluate((f) => { const r = document.querySelector(`.chip.filtro[data-filtro="${f}"]`).getBoundingClientRect(); return { height: r.height }; }, id);
        assert.ok(medida.height >= 43.5, `categoría ${cat}, filtro ${id}: alto táctil ${medida.height} < 44`);
        await chip.tap(); // Playwright comprueba que es visible y que recibe el toque (nada lo tapa)
        await pagina.waitForFunction((f) => document.querySelector(`.chip.filtro[data-filtro="${f}"]`)?.getAttribute('aria-pressed') === 'true', id, { timeout: 3000 });
        const visible = await pagina.evaluate((f) => {
          const c = document.querySelector(`.chip.filtro[data-filtro="${f}"]`).getBoundingClientRect();
          const fila = document.querySelector('.filtros').getBoundingClientRect();
          const hoja = document.querySelector('#ventana').getBoundingClientRect();
          return c.left >= fila.left - 1 && c.right <= fila.right + 1 && c.top >= hoja.top && c.bottom <= hoja.bottom;
        }, id);
        assert.ok(visible, `categoría ${cat}, filtro ${id}: el chip activo queda a la vista`);
        assert.equal(await pagina.locator('.filtros .chip.filtro').count(), total, `categoría ${cat}: los filtros no desaparecen al elegir ${id}`);
      }
      if (cat === 0 || cat === 3) await pagina.screenshot({ path: `capturas/movil-${corto}-1-tienda-cat${cat}.png` });
      await pagina.tap('#cerrar-ventana');
    }
    console.log(`✔ ${nombre}: los filtros de la Tienda se ven y se pulsan en las 5 categorías`);

    // Hoja inferior: se abre, ocupa poco, se amplía, no tapa los controles de cámara y se cierra.
    await pagina.tap('[data-pestana="menu"]');
    await pagina.waitForSelector('#ventana:not([hidden])');
    await pagina.waitForTimeout(300);
    const hoja = await rect(pagina, '#ventana');
    assert.ok(hoja.h <= alto * 0.6, `${nombre}: la hoja ocupa ${Math.round((hoja.h / alto) * 100)} % (máx. 60 %)`);
    assert.ok(hoja.b <= alto && hoja.x >= 0 && hoja.r <= ancho, `${nombre}: la hoja cabe en pantalla`);
    assert.ok((await rect(pagina, '#calle3d')).h >= 150, `${nombre}: con la hoja abierta el restaurante sigue visible (alto del mundo ${Math.round((await rect(pagina, '#calle3d')).h)})`);
    const controles = await rect(pagina, '#controles-3d');
    assert.ok(!solapan(hoja, controles), `${nombre}: la hoja no tapa los controles de cámara`);
    assert.equal(await pagina.isVisible('#controles-3d [data-camara="acercar"]'), true, 'botón + visible en táctil');
    await pagina.screenshot({ path: `capturas/movil-${corto}-2-hoja.png` });
    await pagina.tap('#ampliar-ventana');
    await pagina.waitForTimeout(250);
    const grande = await rect(pagina, '#ventana');
    assert.ok(grande.h > hoja.h * 1.3, `${nombre}: la hoja se amplía`);
    await pagina.screenshot({ path: `capturas/movil-${corto}-3-hoja-grande.png` });
    await pagina.tap('#ampliar-ventana');
    await pagina.waitForTimeout(250);
    assert.ok(Math.abs((await rect(pagina, '#ventana')).h - hoja.h) < 2, `${nombre}: la hoja vuelve a su tamaño`);
    await pagina.tap('#cerrar-ventana');
    assert.equal(await pagina.isHidden('#ventana'), true, `${nombre}: la hoja se cierra`);
    // Cada pestaña de la barra abre y cierra su hoja con un toque.
    for (const id of await pagina.$$eval('#pestanas [data-pestana]', (bs) => bs.map((b) => b.dataset.pestana))) {
      await pagina.tap(`#pestanas [data-pestana="${id}"]`);
      assert.equal(await pagina.isVisible('#ventana'), true, `${nombre}: la pestaña ${id} abre la hoja`);
      const h = await rect(pagina, '#ventana');
      assert.ok(h.b <= alto && h.y >= 0, `${nombre}: la hoja de ${id} cabe`);
    }
    await pagina.tap('#cerrar-ventana');
    console.log(`✔ ${nombre}: hoja inferior (abrir, ampliar, reducir, cerrar; no tapa los controles)`);

    // Diálogos: caben en la pantalla y se cierran.
    await pagina.tap('#abrir-ajustes');
    await pagina.waitForSelector('#ajustes[open]');
    const dlg = await rect(pagina, '#ajustes');
    assert.ok(dlg.y >= 0 && dlg.b <= alto + 0.5 && dlg.x >= 0 && dlg.r <= ancho + 0.5, `${nombre}: Ajustes cabe en pantalla`);
    await pagina.screenshot({ path: `capturas/movil-${corto}-4-ajustes.png` });
    await pagina.tap('#ajustes form[method="dialog"] button');
    assert.equal(await pagina.evaluate(() => document.querySelector('#ajustes').open), false, `${nombre}: Ajustes se cierra`);
    await pagina.evaluate(() => document.querySelector('#traspaso').showModal());
    const tr = await rect(pagina, '#traspaso');
    assert.ok(tr.y >= 0 && tr.b <= alto + 0.5 && tr.r <= ancho + 0.5, `${nombre}: Traspaso cabe`);
    await pagina.tap('#traspaso button[value="cancelar"]');
    await pagina.evaluate(() => document.querySelector('#ausencia').showModal());
    const au = await rect(pagina, '#ausencia');
    assert.ok(au.y >= 0 && au.b <= alto + 0.5 && au.r <= ancho + 0.5, `${nombre}: Ausencia cabe`);
    await pagina.tap('#ausencia button');
    console.log(`✔ ${nombre}: Ajustes, Traspaso y Ausencia caben y se cierran`);

    // Zoom con los dedos en la calle: pellizco hacia fuera acerca, hacia dentro aleja; un dedo recorre la calle.
    const v0 = await vistaDe(pagina);
    assert.equal(v0.vista, 'calle');
    await pellizcar(pagina, ancho / 2, alto / 2.2, 80, 260);
    const v1 = await vistaDe(pagina);
    assert.ok(v1.distancia < v0.distancia - 2, `${nombre}: el pellizco acerca la calle (${v0.distancia} → ${v1.distancia})`);
    assert.ok(v1.distancia >= v1.distanciaMin - 0.01, 'la distancia respeta el mínimo');
    await pellizcar(pagina, ancho / 2, alto / 2.2, 260, 40);
    const v2 = await vistaDe(pagina);
    assert.ok(v2.distancia > v1.distancia + 2, `${nombre}: el pellizco hacia dentro aleja (${v1.distancia} → ${v2.distancia})`);
    await pellizcar(pagina, ancho / 2, alto / 2.2, 20, ancho - 40);
    assert.ok((await vistaDe(pagina)).distancia >= v0.distanciaMin - 0.01, 'zoom limitado por dentro');
    await pellizcar(pagina, ancho / 2, alto / 2.2, ancho - 40, 20);
    assert.ok((await vistaDe(pagina)).distancia <= v0.distanciaMax + 0.01, 'zoom limitado por fuera');
    const antes = (await vistaDe(pagina)).camaraX;
    await arrastrarDedo(pagina, ancho * 0.8, alto / 2.2, ancho * 0.2, alto / 2.2);
    assert.notEqual((await vistaDe(pagina)).camaraX, antes, `${nombre}: arrastrar con un dedo recorre la calle`);
    assert.equal(await pagina.evaluate(() => window.visualViewport.scale), 1, `${nombre}: la página no hace zoom`);
    // Botones − y + en la calle
    const dB = (await vistaDe(pagina)).distancia;
    await pagina.tap('#controles-3d [data-camara="acercar"]');
    await pagina.waitForTimeout(500);
    assert.ok((await vistaDe(pagina)).distancia < dB, `${nombre}: el botón + acerca`);
    await pagina.tap('#controles-3d [data-camara="alejar"]');
    await pagina.waitForTimeout(500);
    console.log(`✔ ${nombre}: pellizco y arrastre en la calle`);

    // Interior: el pellizco cambia el zoom (con límites) y un dedo desplaza.
    await pagina.tap('#cambiar-vista');
    await pagina.waitForFunction(() => window.laCalle.vista().vista === 'interior' && window.laCalle.vista().modelos, null, { timeout: 20000 });
    await pagina.waitForTimeout(500);
    const i0 = await vistaDe(pagina);
    assert.equal(i0.zoom, 1);
    await pellizcar(pagina, ancho / 2, alto / 2, 60, 240);
    const i1 = await vistaDe(pagina);
    assert.ok(i1.zoom > 1.5, `${nombre}: el pellizco acerca el interior (zoom ${i1.zoom})`);
    await pellizcar(pagina, ancho / 2, alto / 2, 20, ancho - 40);
    assert.ok((await vistaDe(pagina)).zoom <= i0.zoomMax + 0.001, `${nombre}: zoom máximo del interior`);
    await pellizcar(pagina, ancho / 2, alto / 2, ancho - 40, 20);
    await pellizcar(pagina, ancho / 2, alto / 2, ancho - 40, 20);
    assert.ok((await vistaDe(pagina)).zoom >= i0.zoomMin - 0.001, `${nombre}: zoom mínimo del interior`);
    await pagina.tap('#controles-3d [data-camara="acercar"]');
    assert.ok((await vistaDe(pagina)).zoom > 0.8, 'el botón + acerca en el interior');
    assert.equal(await pagina.evaluate(() => window.visualViewport.scale), 1, `${nombre}: la página no hace zoom en el interior`);
    await pagina.screenshot({ path: `capturas/movil-${corto}-5-interior-zoom.png` });
    console.log(`✔ ${nombre}: pellizco en el interior`);
    await contexto.close();
  }

  // En horizontal: hoja como columna a la derecha, Tienda y chips accesibles, el mundo sigue visible.
  if (!process.env.SOLO_NUEVO) {
    const { contexto, pagina } = await nuevaPagina(HORIZONTAL);
    await pagina.screenshot({ path: 'capturas/movil-horizontal-0-calle.png' });
    await pagina.tap('[data-pestana="mobiliario"]');
    await pagina.waitForTimeout(500);
    const hoja = await rect(pagina, '#ventana');
    const mundo = await rect(pagina, '#mundo');
    assert.ok(hoja.x > 740 * 0.4 && hoja.b <= 360 && hoja.y >= 0, 'horizontal: la hoja es una columna a la derecha y cabe');
    assert.ok(mundo.r <= hoja.x, 'horizontal: el mundo queda a la izquierda de la hoja');
    assert.ok((await rect(pagina, '#calle3d')).h >= 200, 'horizontal: el mundo conserva altura con la hoja abierta');
    assert.ok(!solapan(hoja, await rect(pagina, '#controles-3d')), 'horizontal: la hoja no tapa los controles');
    for (const id of ['sala', 'cocina', 'terraza', 'decoracion', 'obras', 'equipo', 'estilo']) {
      await pagina.tap(`.chip.filtro[data-filtro="${id}"]`);
      assert.equal(await pagina.getAttribute(`.chip.filtro[data-filtro="${id}"]`, 'aria-pressed'), 'true');
    }
    await pagina.screenshot({ path: 'capturas/movil-horizontal-1-tienda.png' });
    await pagina.tap('#cerrar-ventana');
    await pagina.tap('#abrir-ajustes');
    const dlg = await rect(pagina, '#ajustes');
    assert.ok(dlg.y >= 0 && dlg.b <= 360.5, 'horizontal: Ajustes cabe');
    await pagina.tap('#ajustes form[method="dialog"] button');
    console.log('✔ horizontal: hoja lateral, filtros y Ajustes');
    await contexto.close();
  }

  // ---------- Dispositivo y controles: detección, override y edición de muebles solo con toques ----------
  const clasesDe = (pagina) => pagina.evaluate(() => ({ ...Object.fromEntries(['tactil', 'movil', 'tableta', 'escritorio', 'instalada'].map((c) => [c, document.body.classList.contains(c)])), dispositivo: document.body.dataset.dispositivo }));
  const visible = (pagina, sel) => pagina.isVisible(sel);
  const ponerControles = async (pagina, valor, toque = true) => {
    await (toque ? pagina.tap('#abrir-ajustes') : pagina.click('#abrir-ajustes'));
    await pagina.selectOption('#controles', valor);
    await (toque ? pagina.tap('#ajustes form[method="dialog"] button') : pagina.click('#ajustes form[method="dialog"] button'));
  };

  {
    // Un móvil: táctil automático; forzar «ratón y teclado» cambia clases y controles, y se recuerda al recargar.
    const { contexto, pagina } = await nuevaPagina(MOVILES['iPhone 13 (390×844)']);
    assert.deepEqual(await clasesDe(pagina), { tactil: true, movil: true, tableta: false, escritorio: false, instalada: false, dispositivo: 'movil' });
    assert.equal(await visible(pagina, '#controles-3d [data-camara="acercar"]'), true, 'móvil auto: botón +');
    await ponerControles(pagina, 'raton');
    assert.equal((await clasesDe(pagina)).tactil, false, 'móvil con «ratón y teclado»: sin clase táctil');
    assert.equal((await clasesDe(pagina)).movil, true, 'sigue siendo un móvil');
    assert.equal(await visible(pagina, '#controles-3d [data-camara="acercar"]'), false, 'móvil con ratón: sin botones − +');
    assert.equal(await pagina.evaluate(() => localStorage.getItem('la-calle:controles')), 'raton');
    assert.equal(await pagina.evaluate(() => window.laCalle.dispositivo().controlesElegidos), 'raton');
    await pagina.reload();
    await pagina.waitForFunction(() => window.laCalle?.vista().en3d && window.laCalle.vista().modelos, null, { timeout: 40000 });
    assert.equal((await clasesDe(pagina)).tactil, false, 'el override sobrevive a recargar');
    // Con ratón forzado, los textos de edición hablan de teclas; con táctil, no.
    await pagina.evaluate(() => document.querySelector('#cambiar-vista').click());
    await pagina.waitForFunction(() => window.laCalle.vista().vista === 'interior');
    assert.match(await pagina.textContent('#estado-edicion'), /clic en un objeto/);
    await ponerControles(pagina, 'auto', false);
    assert.equal((await clasesDe(pagina)).tactil, true);
    assert.doesNotMatch(await pagina.textContent('#estado-edicion'), /clic|tecla|Esc/, 'texto táctil sin teclas');
    await contexto.close();

    // Un ordenador: ratón; forzar «táctil» enseña los botones fáciles sin cambiar el tipo.
    const escritorio = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    await escritorio.addInitScript(() => { try { localStorage.setItem('la-calle:tutorial', JSON.stringify({ paso: 6, saltado: true, completado: false })); } catch { /* */ } });
    const pe = await escritorio.newPage();
    pe.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[${m.type()}] ${m.text()}`); });
    pe.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));
    await pe.goto(URL);
    await pe.waitForFunction(() => window.laCalle?.vista().en3d && window.laCalle.vista().modelos && window.laCalle.vista().personajes, null, { timeout: 40000 });
    assert.deepEqual(await clasesDe(pe), { tactil: false, movil: false, tableta: false, escritorio: true, instalada: false, dispositivo: 'escritorio' });
    assert.equal(await visible(pe, '#controles-3d [data-camara="acercar"]'), false, 'escritorio: sin botones − +');
    await ponerControles(pe, 'tactil', false);
    const forzado = await clasesDe(pe);
    assert.equal(forzado.tactil, true); assert.equal(forzado.escritorio, true);
    assert.equal(await visible(pe, '#controles-3d [data-camara="acercar"]'), true, 'escritorio con táctil forzado: botones − +');
    await pe.screenshot({ path: 'capturas/movil-escritorio-tactil-forzado.png' });
    await escritorio.close();
    console.log('✔ dispositivo: clases por tipo, override a ratón en un móvil y a táctil en escritorio (se guarda y cambia los controles)');
  }

  {
    // Una tableta grande en táctil: controles fáciles con la disposición de pantalla ancha.
    const TABLETA = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPad (gen 7)'].userAgent };
    const { contexto, pagina } = await nuevaPagina(TABLETA);
    const c = await clasesDe(pagina);
    assert.deepEqual([c.tactil, c.tableta, c.movil, c.escritorio], [true, true, false, false], 'tableta táctil');
    assert.equal(await visible(pagina, '#controles-3d [data-camara="acercar"]'), true, 'tableta: botones − +');
    const pequenos = await pagina.evaluate(() => [...document.querySelectorAll('.boton-redondo, #pestanas button')].filter((e) => e.offsetParent).map((e) => ({ id: e.id || e.dataset.pestana || e.dataset.camara, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })).filter((e) => e.w < 43.5 || e.h < 43.5));
    assert.deepEqual(pequenos, [], 'tableta: objetivos táctiles de 44 px');
    await pagina.tap('[data-pestana="mobiliario"]');
    await pagina.waitForSelector('.filtros .chip.filtro');
    const chip = await pagina.evaluate(() => document.querySelector('.chip.filtro').getBoundingClientRect().height);
    assert.ok(chip >= 43.5, `tableta: chip de filtro de ${chip}px`);
    await pagina.screenshot({ path: 'capturas/movil-tableta-tienda.png' });
    await contexto.close();
    console.log('✔ tableta 1024×768: clase tableta + táctil, botones − + y objetivos de 44 px');
  }

  {
    // Colocar, girar, mover, guardar y vender un mueble SOLO con toques (sin teclado ni ratón).
    const { contexto, pagina } = await nuevaPagina(MOVILES['iPhone 13 (390×844)']);
    await modificarPartida(pagina, (almacen) => {
      const d = JSON.parse(almacen.getItem('la-calle:partida'));
      d.estado.locales[0].dinero = 5000;
      almacen.setItem('la-calle:partida', JSON.stringify(d));
    });
    await pagina.tap('#cambiar-vista');
    await pagina.waitForFunction(() => window.laCalle.vista().vista === 'interior' && window.laCalle.vista().modelos, null, { timeout: 20000 });
    await pagina.waitForTimeout(500);
    const estadoLocal = () => pagina.evaluate(() => window.laCalle.estado().locales[0]);
    const mesas = async () => (await estadoLocal()).plano.objetos.filter((o) => o.tipo === 'mesa_2');
    // Una casilla libre de la sala cuyo centro cae sobre el lienzo (no bajo la interfaz).
    async function casillaLibre(rot = 0, evitar = []) {
      const local = await estadoLocal();
      for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) {
        if (evitar.some((e) => e.x === x && e.y === y)) continue;
        if (comprobarColocacion(local, 'mesa_2', 'sala', x, y, rot) !== null) continue;
        const pt = await pagina.evaluate(([x, y]) => window.laCalle.pantallaDeCasilla('sala', x, y), [x, y]);
        const encima = await pagina.evaluate(([px, py]) => document.elementFromPoint(px, py)?.id, [pt.x, pt.y]);
        if (encima === 'interior3d') return { x, y, pt };
      }
      throw new Error('no hay casilla libre a la vista');
    }
    const tocar = (pt) => pagina.touchscreen.tap(pt.x, pt.y);
    const boton = (nombre) => pagina.locator(`#estado-edicion [data-edicion="${nombre}"]`);
    const antes = (await mesas()).length;

    // Comprar y colocar: se elige el destino con un toque y se confirma con ✔ (no se coloca a la primera).
    await pagina.tap('[data-pestana="mobiliario"]');
    await pagina.tap('button[data-accion="elegirObjeto"][data-objeto="mesa_2"]');
    await pagina.waitForSelector('#estado-edicion [data-edicion="confirmar"]');
    assert.equal(await pagina.locator('#ventana').isVisible(), false, 'al colocar, la hoja se cierra para ver el local');
    assert.equal(await boton('confirmar').isDisabled(), true, 'sin destino, ✔ está desactivado');
    assert.match(await pagina.textContent('#estado-edicion'), /toca una casilla/i);
    assert.doesNotMatch(await pagina.textContent('#estado-edicion'), /clic|tecla|Esc/);
    const destino = await casillaLibre();
    await tocar(destino.pt);
    await pagina.waitForFunction(() => !document.querySelector('#estado-edicion [data-edicion="confirmar"]')?.disabled);
    assert.equal((await mesas()).length, antes, 'un toque solo enseña el fantasma: aún no se coloca');
    for (const nombre of ['confirmar', 'girar', 'cancelar']) {
      const caja = await boton(nombre).boundingBox();
      assert.ok(caja.height >= 43.5 && caja.width >= 43.5, `botón ${nombre}: ${caja.width}×${caja.height} px`);
    }
    await boton('girar').tap();
    await pagina.screenshot({ path: 'capturas/movil-editar-1-fantasma.png' });
    await boton('girar').tap(); // vuelve a su giro
    await pagina.waitForFunction(() => !document.querySelector('#estado-edicion [data-edicion="confirmar"]')?.disabled);
    await boton('confirmar').tap();
    await pagina.waitForFunction((n) => window.laCalle.estado().locales[0].plano.objetos.filter((o) => o.tipo === 'mesa_2').length === n, antes + 1);
    console.log('  · colocar con toque + ✔');
    await boton('cancelar').tap(); // al comprar se sigue en modo colocar (para otra mesa): ✕ lo termina
    await pagina.waitForFunction(() => !document.querySelector('#estado-edicion [data-edicion="confirmar"]'));

    // Tocar el mueble lo elige: Mover, Girar, Guardar, Vender y Soltar con tamaño de dedo.
    const nueva = (await mesas()).find((m) => !m.preexistente && m.x === destino.x && m.y === destino.y) ?? (await mesas()).at(-1);
    const pt = await pagina.evaluate((m) => window.laCalle.pantallaDeCasilla('sala', m.x, m.y), nueva);
    await tocar(pt);
    await pagina.waitForSelector('#estado-edicion [data-edicion="guardar"]');
    for (const nombre of ['mover', 'girar', 'guardar', 'vender', 'cancelar']) {
      const caja = await boton(nombre).boundingBox();
      assert.ok(caja.height >= 43.5 && caja.width >= 43.5, `botón ${nombre} del mueble: ${caja.width}×${caja.height} px`);
    }
    assert.doesNotMatch(await pagina.innerText('#estado-edicion'), /Supr|\bM\b|\bR\b/, 'sin teclas en la barra del mueble');
    assert.equal(await pagina.evaluate(() => document.body.classList.contains('editando-plano')), true);
    await pagina.screenshot({ path: 'capturas/movil-editar-2-mueble.png' });
    const rotAntes = nueva.rot;
    await boton('girar').tap();
    await pagina.waitForFunction(([u, r]) => window.laCalle.estado().locales[0].plano.objetos.find((o) => o.uid === u).rot !== r, [nueva.uid, rotAntes ?? 0]);
    console.log('  · tocar el mueble y girarlo');

    // Mover: toca otra casilla, ✔ Mover aquí.
    await boton('mover').tap();
    await pagina.waitForSelector('#estado-edicion [data-edicion="confirmar"]');
    const otra = await casillaLibre((await mesas()).find((m) => m.uid === nueva.uid).rot, [destino]);
    await tocar(otra.pt);
    await pagina.waitForFunction(() => !document.querySelector('#estado-edicion [data-edicion="confirmar"]')?.disabled);
    await tocar(otra.pt); // tocar la misma casilla otra vez también confirma
    await pagina.waitForFunction(([u, x, y]) => { const o = window.laCalle.estado().locales[0].plano.objetos.find((q) => q.uid === u); return o.x === x && o.y === y; }, [nueva.uid, otra.x, otra.y]);
    console.log('  · mover con dos toques en el destino');

    // Toque largo = clic derecho: suelta la selección.
    await pagina.waitForSelector('#estado-edicion [data-edicion="guardar"]');
    const cdp = await pagina.context().newCDPSession(pagina);
    const sitio = await pagina.evaluate(() => { const r = document.querySelector('#interior3d').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height * 0.6 }; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sitio.x, y: sitio.y, id: 1 }] });
    await pagina.waitForTimeout(800);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await pagina.waitForFunction(() => !document.querySelector('#estado-edicion [data-edicion="guardar"]'), null, { timeout: 3000 });
    // Y en modo colocar, el toque largo cancela.
    await pagina.tap('[data-pestana="mobiliario"]');
    await pagina.tap('button[data-accion="elegirObjeto"][data-objeto="mesa_2"]');
    await pagina.waitForSelector('#estado-edicion [data-edicion="confirmar"]');
    const cdp2 = await pagina.context().newCDPSession(pagina);
    await cdp2.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sitio.x, y: sitio.y, id: 1 }] });
    await pagina.waitForTimeout(800);
    await cdp2.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp2.detach();
    await pagina.waitForFunction(() => !document.querySelector('#estado-edicion [data-edicion="confirmar"]'), null, { timeout: 3000 });
    assert.equal((await mesas()).length, antes + 1, 'el toque largo no coloca nada');
    console.log('  · toque largo cancela (seleccionado y colocando)');

    // Guardar: la mesa vuelve al almacén. Vender pide un segundo toque.
    await tocar((await pagina.evaluate((m) => window.laCalle.pantallaDeCasilla('sala', m.x, m.y), (await mesas()).find((m) => m.uid === nueva.uid))));
    await pagina.waitForSelector('#estado-edicion [data-edicion="guardar"]');
    await boton('guardar').tap();
    await pagina.waitForFunction((n) => window.laCalle.estado().locales[0].plano.objetos.filter((o) => o.tipo === 'mesa_2').length === n, antes);
    assert.equal((await estadoLocal()).almacen.mesa_2, 1, 'la mesa guardada está en el almacén');
    // Colocarla de nuevo desde el almacén y venderla desde la barra del mueble.
    await pagina.tap('[data-pestana="mobiliario"]');
    await pagina.tap('.chip.filtro[data-filtro="almacen"]');
    await pagina.tap('button[data-accion="colocarAlmacen"][data-objeto="mesa_2"]');
    await pagina.waitForSelector('#estado-edicion [data-edicion="confirmar"]');
    const sitio2 = await casillaLibre();
    await tocar(sitio2.pt);
    await pagina.waitForFunction(() => !document.querySelector('#estado-edicion [data-edicion="confirmar"]')?.disabled);
    await boton('confirmar').tap();
    await pagina.waitForFunction((n) => window.laCalle.estado().locales[0].plano.objetos.filter((o) => o.tipo === 'mesa_2').length === n, antes + 1, { timeout: 8000 })
      .catch(async (e) => { throw new Error(`${e.message}\naviso: ${await pagina.textContent('#aviso-flotante')} | barra: ${await pagina.innerText('#estado-edicion')} | casilla ${JSON.stringify(sitio2)}`); });
    await tocar(sitio2.pt);
    await pagina.waitForSelector('#estado-edicion [data-edicion="vender"]');
    const dinero0 = (await estadoLocal()).dinero;
    await boton('vender').tap();
    assert.match(await boton('vender').textContent(), /Seguro/, 'vender pide confirmar con un segundo toque');
    assert.equal((await mesas()).length, antes + 1, 'el primer toque no vende');
    await boton('vender').tap();
    await pagina.waitForFunction((n) => window.laCalle.estado().locales[0].plano.objetos.filter((o) => o.tipo === 'mesa_2').length === n, antes);
    assert.ok((await estadoLocal()).dinero > dinero0, 'vender da monedas');
    console.log('  · guardar, colocar desde el almacén y vender con confirmación');
    await pagina.screenshot({ path: 'capturas/movil-editar-3-final.png' });
    await contexto.close();
    console.log('✔ colocar, girar, mover, guardar y vender un mueble solo con toques (y toque largo = cancelar)');
  }

  {
    // Chat de calle en el móvil (servidor de prueba dentro de la página): la hoja inferior deja a la vista el campo y el
    // botón (de 44 px) por encima de la barra de pestañas, no se enfoca solo (saltaría el teclado) y escribir y enviar funciona.
    const c = await navegador.newContext(MOVILES['iPhone 13 (390×844)']);
    await c.addInitScript(() => {
      try { if (!localStorage.getItem('la-calle:tutorial')) localStorage.setItem('la-calle:tutorial', JSON.stringify({ paso: 6, saltado: true, completado: false })); } catch { /* about:blank */ }
    });
    const pagina = await c.newPage();
    pagina.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[${m.type()}] ${m.text()}`); });
    pagina.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));
    const URL_CHAT = `${URL}?red-prueba`;
    await pagina.goto(URL_CHAT);
    await pagina.waitForFunction(() => window.laCalle?.vista().en3d && window.laCalle.vista().modelos && window.laCalle.vista().personajes, null, { timeout: 40000 });
    assert.equal(await pagina.locator('#pestanas [data-pestana="chat"]').count(), 0, 'en solitario no hay pestaña Chat');
    await pagina.tap('#pestanas [data-pestana="amigos"]');
    await pagina.fill('form[data-amigos="enlace"] input[name="email"]', 'movil@prueba.es');
    await pagina.tap('form[data-amigos="enlace"] button[type="submit"]');
    await pagina.waitForSelector('form[data-amigos="crear"]');
    await pagina.fill('form[data-amigos="crear"] input[name="nombreCalle"]', 'Calle Móvil');
    await pagina.fill('form[data-amigos="crear"] input[name="nombreLocal"]', 'Casa Móvil');
    await pagina.selectOption('form[data-amigos="crear"] select[name="bots"]', '0');
    await pagina.tap('form[data-amigos="crear"] button[type="submit"]');
    await pagina.waitForURL(URL_CHAT);
    await pagina.waitForFunction(() => window.laCalle?.enLinea()?.ultimaSync && window.laCalle.vista().en3d, null, { timeout: 40000 });
    await pagina.tap('#pestanas [data-pestana="chat"]');
    await pagina.waitForSelector('.chat-form');
    await pagina.waitForTimeout(400);
    const dockChat = await rect(pagina, '#pestanas [data-pestana="chat"]');
    const campo = await rect(pagina, '.chat-campo');
    const enviar = await rect(pagina, '.chat-enviar');
    const dock = await rect(pagina, '#pestanas');
    const hoja = await rect(pagina, '#ventana');
    assert.ok(campo.h >= 43.5 && enviar.h >= 43.5 && enviar.w >= 43.5, `campo (${campo.h}) y botón (${enviar.h}×${enviar.w}) de 44 px`);
    assert.ok(campo.b <= dock.y && hoja.b <= dock.y + 1, `el campo (${campo.b}) queda por encima de la barra de pestañas (${dock.y})`);
    assert.ok(campo.x >= 0 && campo.r <= 390 && enviar.r <= 390 && campo.y >= hoja.y, 'campo y botón caben en la hoja y en la pantalla');
    assert.notEqual(await pagina.evaluate(() => document.activeElement?.className), 'chat-campo', 'con el dedo el campo no se enfoca solo');
    console.log(`  (pestaña Chat en la barra: ${Math.round(dockChat.w)}×${Math.round(dockChat.h)} px con ${await pagina.locator('#pestanas [data-pestana]').count()} pestañas)`);
    await pagina.tap('.chat-campo');
    await pagina.keyboard.type('Hola desde el móvil');
    await pagina.tap('.chat-enviar');
    await pagina.waitForSelector('.chat-mensaje.mio');
    assert.equal(await pagina.textContent('.chat-mensaje.mio .chat-texto'), 'Hola desde el móvil');
    assert.equal(await pagina.inputValue('.chat-campo'), '');
    await pagina.screenshot({ path: 'capturas/movil-chat.png' });
    // Teclado en pantalla (simulado: Chromium headless no lo tiene): el visualViewport se encoge 330 px y la hoja sube.
    await pagina.evaluate(() => {
      const vv = window.visualViewport;
      Object.defineProperty(vv, 'height', { configurable: true, get: () => window.innerHeight - 330 });
      vv.dispatchEvent(new Event('resize'));
    });
    await pagina.waitForFunction(() => document.body.classList.contains('teclado-abierto'));
    await pagina.waitForTimeout(300);
    const conTeclado = await rect(pagina, '.chat-form');
    const campoConTeclado = await rect(pagina, '.chat-campo');
    const hojaConTeclado = await rect(pagina, '#ventana');
    assert.ok(hojaConTeclado.b <= 844 - 330 && campoConTeclado.b <= 844 - 330, `con el teclado (330 px) el campo (${campoConTeclado.b}) queda por encima de él`);
    assert.ok(campoConTeclado.y >= 0 && hojaConTeclado.y >= 0 && conTeclado.h > 0, 'y la hoja sigue entera en pantalla');
    await pagina.screenshot({ path: 'capturas/movil-chat-teclado.png' });
    await pagina.evaluate(() => {
      delete window.visualViewport.height;
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await pagina.waitForFunction(() => !document.body.classList.contains('teclado-abierto'));
    await c.close();
    console.log('✔ chat en móvil: campo y botón de 44 px por encima de la barra, enviar con toques y hoja por encima del teclado (simulado)');
  }

  {
    // Tutorial: en táctil no menciona teclas y se aparta mientras se edita; en escritorio sigue igual.
    const c = await navegador.newContext(MOVILES['iPhone 13 (390×844)']);
    const pagina = await c.newPage();
    pagina.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[${m.type()}] ${m.text()}`); });
    await pagina.goto(URL);
    await pagina.waitForSelector('#tutorial:not([hidden])');
    const texto = await pagina.textContent('#tutorial p');
    assert.doesNotMatch(texto, /tecla|clic|\bR\b/, `el tutorial táctil no menciona teclas: «${texto}»`);
    const caja = await rect(pagina, '#tutorial');
    assert.ok(caja.h <= 160 && caja.r <= 390.5, `la tarjeta del tutorial es compacta (${Math.round(caja.h)} px)`);
    await pagina.screenshot({ path: 'capturas/movil-tutorial.png' });
    await c.close();
    console.log('✔ tutorial táctil: sin teclas y compacto');
  }

  assert.deepEqual(errores, [], `la consola debe quedar limpia:\n${errores.join('\n')}`);
  console.log('✔ consola limpia en móvil');
} finally {
  await navegador.close();
  servidor.kill();
}
