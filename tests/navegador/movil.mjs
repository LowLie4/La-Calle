// Comprobación en móvil (Chromium con pantalla táctil emulada): filtros de la Tienda en cada categoría, hoja inferior,
// pellizco para hacer zoom en la calle y en el interior, diálogos que caben y consola limpia.
// Uso: node tests/navegador/movil.mjs   (lo lanza también npm run navegador; PUERTO_MOVIL cambia el puerto)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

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
  for (const [nombre, perfil] of Object.entries(MOVILES)) {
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
  {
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

  assert.deepEqual(errores, [], `la consola debe quedar limpia:\n${errores.join('\n')}`);
  console.log('✔ consola limpia en móvil');
} finally {
  await navegador.close();
  servidor.kill();
}
