// App instalable (PWA): manifiesto e iconos, service worker sobre el build servido en una subcarpeta (/La-Calle/, como
// GitHub Pages), juego sin conexión tras la primera visita, nada de Supabase ni de inicio de sesión en la caché,
// aviso de versión nueva, botón «Instalar la app» y consola limpia.
// Uso: node tests/navegador/pwa.mjs   (lo lanza también npm run navegador; PUERTO_PWA cambia el puerto)
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PUERTO = Number(process.env.PUERTO_PWA || 5198);
const BASE = `http://localhost:${PUERTO}/La-Calle/`;
mkdirSync('capturas', { recursive: true });

// Build de producción en una carpeta temporal (el SW solo se registra en producción).
const salida = mkdtempSync(join(tmpdir(), 'la-calle-pwa-'));
const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', salida, '--emptyOutDir'], { encoding: 'utf8' });
assert.equal(build.status, 0, `el build falla:\n${build.stdout}\n${build.stderr}`);
const { VERSION } = await import('../../js/version.js');

// Se sirve en /La-Calle/ con vite preview (--base simula la subcarpeta de GitHub Pages).
const servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--outDir', salida, '--base', '/La-Calle/', '--port', String(PUERTO), '--strictPort'],
  { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((listo, fallo) => {
  const t = setTimeout(() => fallo(new Error('vite preview no arrancó')), 20000);
  servidor.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); listo(); } });
});

const errores = [];
const navegador = await chromium.launch();
/** Contexto nuevo con el tutorial saltado (su tarjeta taparía botones). */
async function contextoNuevo(opciones) {
  const c = await navegador.newContext(opciones);
  await c.addInitScript(() => {
    try { if (!localStorage.getItem('la-calle:tutorial')) localStorage.setItem('la-calle:tutorial', JSON.stringify({ paso: 6, saltado: true, completado: false })); } catch { /* about:blank */ }
  });
  return c;
}
const alerta = (pagina) => {
  pagina.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) errores.push(`[${m.type()}] ${m.text()}`);
  });
  pagina.on('pageerror', (e) => errores.push(`[pageerror] ${e.message}`));
};
const listoElJuego = (pagina) => pagina.waitForFunction(() => window.laCalle?.vista().en3d && window.laCalle.vista().modelos && window.laCalle.vista().personajes, null, { timeout: 40000 });

/** Ancho y alto de un PNG (cabecera IHDR). */
const medidaPng = (buf) => ({ ancho: buf.readUInt32BE(16), alto: buf.readUInt32BE(20) });

try {
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
  await contexto.addInitScript(() => {
    try { if (!localStorage.getItem('la-calle:tutorial')) localStorage.setItem('la-calle:tutorial', JSON.stringify({ paso: 6, saltado: true, completado: false })); } catch { /* about:blank */ }
  });

  // ---- Manifiesto e iconos ----
  const r = await contexto.request.get(`${BASE}manifest.webmanifest`);
  assert.equal(r.status(), 200, 'el manifiesto responde 200');
  const m = await r.json();
  assert.equal(m.name, 'La Calle'); assert.equal(m.lang, 'es'); assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './'); assert.equal(m.scope, './');
  assert.ok(m.theme_color && m.background_color, 'colores del tema');
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'), 'hay un icono maskable');
  for (const [tam, finalidad] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
    assert.ok(m.icons.some((i) => i.sizes === tam && i.purpose === finalidad), `falta el icono ${tam} (${finalidad})`);
  }
  for (const icono of m.icons) {
    assert.ok(!icono.src.startsWith('/'), `ruta relativa: ${icono.src}`);
    const ri = await contexto.request.get(new URL(icono.src, `${BASE}manifest.webmanifest`).href);
    assert.equal(ri.status(), 200, `${icono.src} existe`);
    const { ancho, alto } = medidaPng(await ri.body());
    assert.equal(`${ancho}x${alto}`, icono.sizes, `${icono.src} mide lo declarado`);
  }
  const apple = await contexto.request.get(`${BASE}iconos/apple-touch-icon.png`);
  assert.equal(apple.status(), 200);
  assert.deepEqual(medidaPng(await apple.body()), { ancho: 180, alto: 180 });
  console.log('✔ manifiesto válido, rutas relativas e iconos con el tamaño declarado');

  // ---- Primera visita: el service worker se registra y se activa ----
  const pagina = await contexto.newPage();
  alerta(pagina);
  await pagina.goto(BASE);
  const enlaces = await pagina.evaluate(() => ({
    manifiesto: document.querySelector('link[rel="manifest"]')?.href,
    tema: document.querySelector('meta[name="theme-color"]')?.content,
    apple: document.querySelector('link[rel="apple-touch-icon"]')?.href,
    capaz: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content,
    titulo: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content,
    viewport: document.querySelector('meta[name="viewport"]')?.content,
  }));
  assert.equal(enlaces.manifiesto, `${BASE}manifest.webmanifest`);
  assert.ok(enlaces.apple.startsWith(BASE), 'el icono de Apple va por ruta relativa a la app');
  assert.equal(enlaces.capaz, 'yes'); assert.equal(enlaces.titulo, 'La Calle'); assert.ok(enlaces.tema);
  assert.match(enlaces.viewport, /viewport-fit=cover/);
  await listoElJuego(pagina);
  const sw = await pagina.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await new Promise((ok) => { if (navigator.serviceWorker.controller) ok(); else navigator.serviceWorker.addEventListener('controllerchange', ok); });
    return { alcance: reg.scope, estado: reg.active.state, url: reg.active.scriptURL, controla: Boolean(navigator.serviceWorker.controller) };
  });
  assert.equal(sw.alcance, BASE, 'el alcance es la app (subcarpeta)');
  assert.equal(sw.estado, 'activated'); assert.equal(sw.url, `${BASE}sw.js`); assert.ok(sw.controla);
  const textoSw = await (await contexto.request.get(`${BASE}sw.js`)).text();
  assert.ok(!textoSw.includes('__VERSION__') && !textoSw.includes('__PRECACHE_APP__'), 'el plugin rellenó sw.js');
  assert.ok(textoSw.includes(`'${VERSION}'`), 'la versión del juego está en sw.js');
  const cachesIniciales = await pagina.evaluate(async () => {
    const salida = {};
    for (const k of await caches.keys()) salida[k] = (await (await caches.open(k)).keys()).map((q) => q.url);
    return salida;
  });
  const nombreApp = Object.keys(cachesIniciales).find((k) => k.startsWith(`la-calle-app-${VERSION}-`));
  const nombreEst = Object.keys(cachesIniciales).find((k) => k.startsWith('la-calle-estaticos-'));
  assert.ok(nombreApp && nombreEst, `cachés de la app: ${Object.keys(cachesIniciales)}`);
  assert.ok(cachesIniciales[nombreApp].some((u) => u.endsWith('/La-Calle/index.html')) && cachesIniciales[nombreApp].some((u) => u.includes('/assets/')), 'el código está precacheado');
  assert.ok(cachesIniciales[nombreEst].some((u) => u.includes('/modelos/')) && cachesIniciales[nombreEst].some((u) => u.includes('/miniaturas/')), 'modelos y miniaturas precacheados');
  console.log(`✔ service worker activo en ${sw.alcance} (${cachesIniciales[nombreApp].length} archivos de código, ${cachesIniciales[nombreEst].length} de modelos y texturas)`);

  // ---- Nada de Supabase, inicio de sesión ni peticiones que no sean GET en la caché ----
  await contexto.route('https://proyecto-falso.supabase.co/**', (ruta) => ruta.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await contexto.route(`${BASE}auth/**`, (ruta) => ruta.fulfill({ status: 200, contentType: 'application/json', body: '{"sesion":1}' }));
  await contexto.route(`${BASE}api-falsa*`, (ruta) => ruta.fulfill({ status: 200, contentType: 'text/plain', body: 'hola' }));
  const llamadas = await pagina.evaluate(async () => {
    const a = await (await fetch('https://proyecto-falso.supabase.co/rest/v1/calles?select=*')).text();
    const b = await (await fetch('auth/v1/user?access_token=abc')).text();
    const c = await (await fetch('api-falsa', { method: 'POST', body: '{}' })).text();
    const d = await (await fetch('api-falsa?code=1234')).text();
    return { a, b, c, d };
  });
  assert.deepEqual(llamadas, { a: '{"ok":true}', b: '{"sesion":1}', c: 'hola', d: 'hola' }, 'las llamadas llegan a la red tal cual');
  const claves = await pagina.evaluate(async () => {
    const todas = [];
    for (const k of await caches.keys()) for (const q of await (await caches.open(k)).keys()) todas.push(q.url);
    return todas;
  });
  assert.ok(!claves.some((u) => /supabase\.co|\/auth\/|access_token|api-falsa/.test(u)), `no se cachea nada de sesión ni de Supabase: ${claves.filter((u) => /supabase\.co|auth|api-falsa/.test(u))}`);
  await contexto.unroute('https://proyecto-falso.supabase.co/**');
  console.log('✔ Supabase, inicio de sesión y peticiones POST pasan sin tocar la caché');

  // ---- Sin conexión: el juego abre y se juega con lo guardado ----
  await pagina.evaluate(() => window.laCalle && null);
  await pagina.waitForTimeout(500);
  await contexto.setOffline(true);
  await pagina.reload();
  await listoElJuego(pagina);
  const dineroOffline = await pagina.evaluate(() => window.laCalle.estado().locales[0].dinero);
  assert.ok(Number.isFinite(dineroOffline), 'la partida se carga sin red');
  await pagina.click('#cambiar-vista');
  await pagina.waitForFunction(() => window.laCalle.vista().vista === 'interior' && window.laCalle.vista().modelos, null, { timeout: 20000 });
  await pagina.screenshot({ path: 'capturas/pwa-sin-conexion.png' });
  // También con un enlace con ?parámetros (invitación) y sin conexión.
  await pagina.goto(`${BASE}?unirse=ABC123`);
  await listoElJuego(pagina);
  console.log('✔ sin conexión: abre, carga los modelos 3D, entra al local y también con un enlace con parámetros');
  await contexto.setOffline(false);

  // ---- Versión nueva: aviso con botón, sin recargar sola ----
  await pagina.goto(BASE);
  await listoElJuego(pagina);
  const nuevo = textoSw.replace(`'${VERSION}'`, `'${VERSION}-prueba'`);
  assert.notEqual(nuevo, textoSw);
  writeFileSync(join(salida, 'sw.js'), nuevo);
  await pagina.evaluate(() => { window.__marca = 'sin-recargar'; return navigator.serviceWorker.getRegistration().then((r) => r.update()); });
  await pagina.waitForSelector('#aviso-nueva-version', { timeout: 15000 });
  assert.match(await pagina.textContent('#aviso-nueva-version'), /Hay una versión nueva: recarga para actualizar/);
  assert.equal(await pagina.evaluate(() => window.__marca), 'sin-recargar', 'la página no se recarga sola');
  await pagina.screenshot({ path: 'capturas/pwa-version-nueva.png' });
  await Promise.all([pagina.waitForNavigation({ timeout: 15000 }), pagina.click('#aviso-nueva-version [data-recargar]')]);
  await listoElJuego(pagina);
  const tras = await pagina.evaluate(async () => ({ marca: window.__marca ?? null, caches: await caches.keys(), aviso: Boolean(document.getElementById('aviso-nueva-version')) }));
  assert.equal(tras.marca, null, 'la página se recargó al pulsar el botón');
  assert.ok(tras.caches.some((k) => k.startsWith(`la-calle-app-${VERSION}-prueba-`)), `cachés: ${tras.caches}`);
  assert.ok(!tras.caches.some((k) => k.startsWith(`la-calle-app-${VERSION}-`) && !k.includes('prueba')), 'se purgó la caché de la versión vieja');
  assert.equal(tras.aviso, false);
  console.log('✔ versión nueva: aviso con botón, recarga solo al pulsarlo y caché vieja purgada');

  // ---- ?sin-sw: da de baja el service worker y borra las cachés ----
  await pagina.goto(`${BASE}?sin-sw`);
  await pagina.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).length === 0 && !(await caches.keys()).some((k) => k.startsWith('la-calle-')), null, { timeout: 10000 });
  console.log('✔ ?sin-sw desactiva el service worker y limpia las cachés');
  await contexto.close();

  // ---- Instalar la app: Chrome/Android (beforeinstallprompt) ----
  {
    const c = await contextoNuevo({ viewport: { width: 1280, height: 800 } });
    const p = await c.newPage();
    alerta(p);
    await p.goto(`${BASE}?sin-sw`);
    await listoElJuego(p);
    await p.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = async () => { window.__prompt = (window.__prompt ?? 0) + 1; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    await p.click('#abrir-ajustes');
    assert.equal(await p.isVisible('#instalar-app'), true, 'el botón de instalar se ve');
    assert.equal(await p.isVisible('#instalar-ayuda'), false);
    await p.click('#instalar-app');
    assert.equal(await p.evaluate(() => window.__prompt), 1, 'el botón lanza el diálogo de instalación');
    await p.screenshot({ path: 'capturas/pwa-ajustes-instalar.png' });
    await c.close();
  }
  // ---- Instalar la app: iPhone (Safari, sin ese evento) ----
  {
    const c = await contextoNuevo({ ...devices['iPhone 13'] });
    const p = await c.newPage();
    alerta(p);
    await p.goto(`${BASE}?sin-sw`);
    await listoElJuego(p);
    await p.tap('#abrir-ajustes');
    assert.equal(await p.isVisible('#instalar-app'), true);
    assert.match(await p.textContent('#instalar-ayuda'), /Compartir.*Añadir a pantalla de inicio/);
    assert.equal(await p.isVisible('#instalar-ayuda'), true, 'en iPhone se enseña cómo instalarla');
    await p.screenshot({ path: 'capturas/pwa-ajustes-iphone.png' });
    await c.close();
  }
  // ---- Ya instalada (standalone): no se ofrece instalar y la clase `instalada` está puesta ----
  {
    const c = await contextoNuevo({ viewport: { width: 1280, height: 800 } });
    const p = await c.newPage();
    alerta(p);
    // display-mode: standalone se simula con un init script
    await p.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes('display-mode: standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : original(q));
    });
    await p.goto(`${BASE}?sin-sw`);
    await listoElJuego(p);
    await p.click('#abrir-ajustes');
    assert.equal(await p.isHidden('#instalar-bloque'), true, 'instalada: el botón de instalar se oculta');
    assert.equal(await p.evaluate(() => document.body.classList.contains('instalada')), true);
    await c.close();
  }
  console.log('✔ «Instalar la app»: Chrome/Android con el diálogo, iPhone con la ayuda de Safari y oculto si ya está instalada');

  assert.deepEqual(errores, [], `la consola debe quedar limpia:\n${errores.join('\n')}`);
  console.log('✔ consola limpia en la PWA');
} finally {
  await navegador.close();
  servidor.kill();
  rmSync(salida, { recursive: true, force: true });
}
