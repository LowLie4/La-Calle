// Detección del dispositivo con navegadores simulados (sin DOM): táctil, tipo, orientación, instalada y override.
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectar, resolver, clasesDe, crearDispositivo, leerControles, guardarControles, CLAVE_CONTROLES } from '../js/ui/dispositivo.js';

/** Navegador simulado: `medios` es el conjunto de consultas que se cumplen. */
const entorno = (medios, extra = {}) => ({ ancho: 1280, alto: 800, consulta: (q) => medios.includes(q), puntosTactiles: 0, conEventoTactil: false, standalone: false, ...extra });
const MOVIL = ['(pointer: coarse)', '(hover: none)', '(any-pointer: coarse)'];
const ESCRITORIO = ['(pointer: fine)', '(any-pointer: fine)', '(hover: hover)'];

test('un móvil: táctil, tipo móvil y orientación', () => {
  const v = detectar(entorno(MOVIL, { ancho: 390, alto: 844, puntosTactiles: 5, conEventoTactil: true }));
  assert.equal(v.tactil, true);
  assert.equal(v.tipo, 'movil');
  assert.equal(v.orientacion, 'vertical');
  assert.equal(detectar(entorno(MOVIL, { ancho: 844, alto: 390, puntosTactiles: 5 })).orientacion, 'horizontal');
  assert.equal(detectar(entorno(MOVIL, { ancho: 844, alto: 390, puntosTactiles: 5 })).tipo, 'movil', 'el lado corto manda: un móvil girado sigue siendo móvil');
});

test('una tableta: táctil y tipo tableta, también las grandes', () => {
  assert.equal(detectar(entorno(MOVIL, { ancho: 820, alto: 1180, puntosTactiles: 5 })).tipo, 'tableta');
  const grande = detectar(entorno(MOVIL, { ancho: 1366, alto: 1024, puntosTactiles: 5 }));
  assert.equal(grande.tipo, 'tableta');
  assert.equal(grande.tactil, true);
});

test('un escritorio con ratón: no táctil, aunque la ventana sea pequeña', () => {
  const v = detectar(entorno(ESCRITORIO));
  assert.deepEqual([v.tactil, v.tipo, v.hayRaton], [false, 'escritorio', true]);
  assert.equal(detectar(entorno(ESCRITORIO, { ancho: 500, alto: 400 })).tipo, 'escritorio');
});

test('un portátil táctil (puntero principal fino) no es táctil; una tableta sin ratón sin media queries sí', () => {
  assert.equal(detectar(entorno(ESCRITORIO, { puntosTactiles: 10, conEventoTactil: true })).tactil, false);
  assert.equal(detectar(entorno([], { ancho: 800, alto: 1200, puntosTactiles: 5 })).tactil, true, 'sabe tocar y no tiene ratón preciso');
  assert.equal(detectar(entorno([], { conEventoTactil: true, ancho: 500, alto: 900 })).tipo, 'movil');
});

test('instalada como app: display-mode o navigator.standalone', () => {
  assert.equal(detectar(entorno(['(display-mode: standalone)'])).instalada, true);
  assert.equal(detectar(entorno([], { standalone: true })).instalada, true);
  assert.equal(detectar(entorno([])).instalada, false);
});

test('el override manda sobre lo detectado', () => {
  const movil = detectar(entorno(MOVIL, { ancho: 390, alto: 844, puntosTactiles: 5 }));
  assert.equal(resolver(movil, 'auto').tactil, true);
  assert.equal(resolver(movil, 'raton').tactil, false);
  assert.equal(resolver(movil, 'raton').tipo, 'movil', 'el tipo no cambia con el override');
  const pc = detectar(entorno(ESCRITORIO));
  assert.equal(resolver(pc, 'tactil').tactil, true);
  assert.deepEqual(clasesDe(resolver(pc, 'tactil')), { tactil: true, movil: false, tableta: false, escritorio: true, instalada: false });
});

test('guardar y leer el modo de controles: valores raros vuelven a auto', () => {
  const datos = {};
  const almacen = { getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = String(v); } };
  assert.equal(leerControles(almacen), 'auto');
  guardarControles(almacen, 'tactil');
  assert.equal(datos[CLAVE_CONTROLES], 'tactil');
  assert.equal(leerControles(almacen), 'tactil');
  guardarControles(almacen, 'cualquiera');
  assert.equal(leerControles(almacen), 'auto');
  assert.equal(leerControles({ getItem() { throw new Error('bloqueado'); } }), 'auto');
});

test('crearDispositivo: pone clases, reacciona a los cambios de media query y al override', () => {
  const medios = new Set(ESCRITORIO);
  const oyentesMedia = new Map();
  const oyentesVentana = {};
  const clases = new Set();
  const cuerpo = { dataset: {}, classList: { toggle: (c, on) => (on ? clases.add(c) : clases.delete(c)) } };
  const ventana = {
    innerWidth: 1280, innerHeight: 800, navigator: { maxTouchPoints: 0 },
    matchMedia: (q) => ({ get matches() { return medios.has(q); }, addEventListener: (_, f) => oyentesMedia.set(q, f) }),
    addEventListener: (t, f) => { oyentesVentana[t] = f; },
  };
  const datos = {};
  const almacen = { getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = v; } };
  const d = crearDispositivo({ ventana, cuerpo, almacen });
  const avisos = [];
  d.alCambiar((n) => avisos.push(n.tactil));
  assert.deepEqual([...clases].sort(), ['escritorio']);
  assert.equal(cuerpo.dataset.dispositivo, 'escritorio');

  // Se conecta una pantalla táctil: cambian las media queries y avisa el evento change.
  medios.clear(); for (const q of MOVIL) medios.add(q);
  ventana.innerWidth = 390; ventana.innerHeight = 844; ventana.navigator.maxTouchPoints = 5;
  oyentesMedia.get('(pointer: coarse)')();
  assert.deepEqual([...clases].sort(), ['movil', 'tactil']);
  assert.equal(cuerpo.dataset.controles, 'tactil');
  assert.deepEqual(avisos, [true]);

  // Girar el móvil: solo cambia la orientación.
  ventana.innerWidth = 844; ventana.innerHeight = 390;
  oyentesVentana.resize();
  assert.equal(cuerpo.dataset.orientacion, 'horizontal');

  // Override a ratón y teclado: sin clase táctil y se guarda.
  d.fijarControles('raton');
  assert.equal(clases.has('tactil'), false);
  assert.equal(clases.has('movil'), true);
  assert.equal(datos[CLAVE_CONTROLES], 'raton');
  assert.equal(d.tactil(), false);
  d.fijarControles('auto');
  assert.equal(d.tactil(), true);
});
