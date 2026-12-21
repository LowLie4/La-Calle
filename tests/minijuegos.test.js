// Minijuegos de ayuda: la acción `cobrarMinijuego`, sus límites, la migración v8 → v9 y el servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { aplicarAccion, aplicarEnLocal } from '../js/sim/acciones.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { crearLocal, escalar, multiplicadorLocal } from '../js/sim/local.js';
import { CATEGORIAS } from '../js/sim/datos/categorias.js';
import {
  MINIJUEGOS, IDS_MINIJUEGOS, RESULTADOS, MAX_POR_DIA, ESPERA_MINIMA, BONUS_PERFECTO, recompensaMinijuego,
  motivoNoMinijuego, minijuegosHoy, minijuegosVacios,
} from '../js/sim/minijuegos.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { IDS_MINIJUEGOS as IDS_UI, MINIJUEGOS_UI } from '../js/ui/minijuegos/index.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000; // principio de un día de juego
const nuevo = () => crearEstado({ semilla: 5, nombre: 'Prueba', ahoraMs: T0 });
/** El mismo estado, pero en el intervalo `k` (para probar el reloj sin simular). */
const en = (e, k) => ({ ...e, intervalo: k });
const cobrar = (e, juego = 'lavaplatos', resultado = 'bien') => aplicarAccion(e, { tipo: 'cobrarMinijuego', juego, resultado });

test('un local nuevo trae sus límites de minijuegos vacíos', () => {
  assert.deepEqual(crearLocal('X').minijuegos, minijuegosVacios());
  assert.deepEqual(nuevo().locales[0].minijuegos, { dia: -1, hechos: 0, ultimo: null });
});

test('hay al menos 5 minijuegos y cada uno existe también en la interfaz', () => {
  assert.ok(IDS_MINIJUEGOS.length >= 5);
  assert.deepEqual([...IDS_UI].sort(), [...IDS_MINIJUEGOS].sort());
  for (const id of IDS_MINIJUEGOS) {
    assert.ok(MINIJUEGOS[id].base > 0);
    const ui = MINIJUEGOS_UI[id];
    assert.equal(ui.id, id);
    assert.equal(typeof ui.iniciar, 'function');
    assert.ok(ui.nombre && ui.icono && ui.titulo && ui.instrucciones && ui.ancla);
  }
});

test('cobrar suma la recompensa, «perfecto» paga un 50 % más y se escala con la categoría', () => {
  const e = nuevo();
  const antes = e.locales[0].dinero;
  const bien = cobrar(e, 'cocina', 'bien');
  assert.equal(bien.ok, true);
  assert.equal(bien.estado.locales[0].dinero - antes, MINIJUEGOS.cocina.base);
  const perfecto = cobrar(e, 'cocina', 'perfecto');
  assert.equal(perfecto.estado.locales[0].dinero - antes, Math.floor((MINIJUEGOS.cocina.base * BONUS_PERFECTO) / 100));
  assert.ok(perfecto.estado.locales[0].dinero - antes > bien.estado.locales[0].dinero - antes);
  // El estado de entrada no se toca.
  assert.equal(e.locales[0].dinero, antes);
  for (let c = 0; c < CATEGORIAS.length; c++) {
    const l = crearLocal('X', c);
    assert.equal(recompensaMinijuego(l, 'suelo', 'bien'), escalar(MINIJUEGOS.suelo.base, multiplicadorLocal(l)));
  }
  assert.ok(recompensaMinijuego(crearLocal('X', 2), 'suelo', 'bien') > recompensaMinijuego(crearLocal('X', 0), 'suelo', 'bien'));
});

test('el cobro apunta el día, los cobros de hoy y el intervalo', () => {
  const e = en(nuevo(), 3 * INTERVALOS_POR_DIA + 10);
  const r = cobrar(e);
  assert.deepEqual(r.estado.locales[0].minijuegos, { dia: 3, hechos: 1, ultimo: 3 * INTERVALOS_POR_DIA + 10 });
  assert.equal(minijuegosHoy(r.estado.locales[0], 3 * INTERVALOS_POR_DIA + 20), 1);
  assert.equal(minijuegosHoy(r.estado.locales[0], 4 * INTERVALOS_POR_DIA), 0);
});

test('juegos y resultados desconocidos se rechazan, y nunca se cobra sin intervalo', () => {
  const e = nuevo();
  assert.equal(cobrar(e, 'ajedrez').error, 'Ese minijuego no existe.');
  assert.equal(cobrar(e, null).ok, false);
  assert.equal(cobrar(e, 'toString').ok, false);
  assert.equal(cobrar(e, 'cocina', 'genial').error, 'El resultado del minijuego no es válido.');
  assert.equal(cobrar(e, 'cocina', 'fallo').ok, false);
  assert.equal(cobrar(e, 'cocina', null).ok, false);
  for (const r of RESULTADOS) assert.equal(cobrar(e, 'cocina', r).ok, true);
  // Sin contexto de reloj (como en los bots) no se cobra.
  const l = structuredClone(e.locales[0]);
  assert.equal(aplicarEnLocal(l, { tipo: 'cobrarMinijuego', juego: 'cocina', resultado: 'bien' }), 'No se puede cobrar ahora.');
  assert.equal(aplicarEnLocal(l, { tipo: 'cobrarMinijuego', juego: 'cocina', resultado: 'bien' }, { intervalo: 5 }), null);
});

test('hay que esperar entre dos cobros', () => {
  let e = en(nuevo(), 10 * INTERVALOS_POR_DIA + 5);
  e = cobrar(e).estado;
  assert.ok(motivoNoMinijuego(e.locales[0], e.intervalo + 1));
  assert.equal(cobrar(en(e, e.intervalo + ESPERA_MINIMA - 1)).ok, false);
  assert.equal(cobrar(en(e, e.intervalo)).ok, false, 'ni en el mismo intervalo');
  assert.equal(cobrar(en(e, e.intervalo - 1)).ok, false, 'ni hacia atrás');
  assert.equal(cobrar(en(e, e.intervalo + ESPERA_MINIMA)).ok, true);
});

test('hay un tope diario y al día siguiente se renueva', () => {
  const dia = 7;
  let e = en(nuevo(), dia * INTERVALOS_POR_DIA);
  for (let k = 0; k < MAX_POR_DIA; k++) {
    const r = cobrar(en(e, dia * INTERVALOS_POR_DIA + k * ESPERA_MINIMA));
    assert.equal(r.ok, true, `cobro ${k + 1}`);
    e = r.estado;
  }
  assert.equal(e.locales[0].minijuegos.hechos, MAX_POR_DIA);
  const tarde = cobrar(en(e, dia * INTERVALOS_POR_DIA + INTERVALOS_POR_DIA - 1));
  assert.equal(tarde.ok, false);
  assert.match(tarde.error, /Hoy ya has ayudado/);
  const manana = cobrar(en(e, (dia + 1) * INTERVALOS_POR_DIA));
  assert.equal(manana.ok, true);
  assert.deepEqual(manana.estado.locales[0].minijuegos, { dia: dia + 1, hechos: 1, ultimo: (dia + 1) * INTERVALOS_POR_DIA });
});

test('economía: lo máximo que se puede cobrar al día es modesto en todas las categorías', () => {
  const PISO_INGRESOS_DIA = 40000; // referencia mínima de ingresos de un día (diarias.js), céntimos de bar
  const mejor = Math.max(...IDS_MINIJUEGOS.map((id) => MINIJUEGOS[id].base));
  for (let c = 0; c < CATEGORIAS.length; c++) {
    const l = crearLocal('X', c);
    const tope = MAX_POR_DIA * recompensaMinijuego(l, IDS_MINIJUEGOS.find((id) => MINIJUEGOS[id].base === mejor), 'perfecto');
    const dia = escalar(PISO_INGRESOS_DIA, multiplicadorLocal(l));
    assert.ok(tope <= (dia * 10) / 100, `categoría ${c}: ${tope} de ${dia}`);
  }
});

test('subir de categoría no reinicia el cupo del día', async () => {
  const { cumplirMisiones } = await import('./ayudas/misiones.js');
  const e = nuevo();
  cumplirMisiones(e.locales[0]);
  const c = cobrar(en(e, e.intervalo + 1)).estado;
  const subido = aplicarAccion(c, { tipo: 'subirCategoria' });
  assert.equal(subido.ok, true);
  assert.deepEqual(subido.estado.locales[0].minijuegos, c.locales[0].minijuegos);
});

test('migración v8 → v9: cada local recibe sus límites vacíos y nada más cambia', () => {
  const e = crearEstado({ semilla: 77, nombre: 'Casa Vieja', ahoraMs: T0, bots: 3 });
  const v8 = structuredClone(e);
  v8.version = 8;
  for (const l of v8.locales) delete l.minijuegos;
  const m = migrarEstado(8, structuredClone(v8));
  // Las migraciones siguientes (v10: presencia en calles con amigos) no tocan una partida en solitario.
  assert.equal(m.version, VERSION_ESTADO);
  assert.ok(VERSION_ESTADO >= 9);
  for (const l of m.locales) assert.deepEqual(l.minijuegos, { dia: -1, hechos: 0, ultimo: null });
  assert.deepEqual(m, { ...e, version: VERSION_ESTADO });
  // Un local que ya lleva su cupo no lo pierde, y desde muy atrás también se llega a v9.
  const conCupo = structuredClone(v8);
  conCupo.locales[0].minijuegos = { dia: 3, hechos: 2, ultimo: 900 };
  assert.deepEqual(migrarEstado(8, conCupo).locales[0].minijuegos, { dia: 3, hechos: 2, ultimo: 900 });
  assert.equal(migrarEstado(9, structuredClone(e)).version, VERSION_ESTADO);
  assert.equal(migrarEstado(VERSION_ESTADO + 1, structuredClone(e)), null);
  // Tras migrar se puede jugar y cobrar.
  assert.equal(avanzar(m, m.intervalo + 5).estado.locales[0].minijuegos.hechos, 0);
});

test('el servidor rehace «cobrarMinijuego» igual que el navegador y aplica los límites', async () => {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana' }, T0, 4321);
  const id = c.calle.id;
  const leido = (await almacen.leerEstado(id)).estado;
  const t = leido.intervalo;
  // Intervalos de las acciones: tres buenas, una demasiado pronto, otra de «hechos» y una inventada.
  const plan = [
    { intervalo: t + 5, accion: { tipo: 'cobrarMinijuego', juego: 'lavaplatos', resultado: 'bien' }, ok: true },
    { intervalo: t + 6, accion: { tipo: 'cobrarMinijuego', juego: 'cocina', resultado: 'perfecto' }, ok: false },
    { intervalo: t + 5 + ESPERA_MINIMA, accion: { tipo: 'cobrarMinijuego', juego: 'suelo', resultado: 'perfecto' }, ok: true },
    { intervalo: t + 5 + ESPERA_MINIMA, accion: { tipo: 'cobrarMinijuego', juego: 'ajedrez', resultado: 'bien' }, ok: false },
    { intervalo: t + 5 + 2 * ESPERA_MINIMA, accion: { tipo: 'cobrarMinijuego', juego: 'camarero', resultado: 'oro' }, ok: false },
    { intervalo: t + 5 + 2 * ESPERA_MINIMA, accion: { tipo: 'cobrarMinijuego', juego: 'cliente', resultado: 'bien' }, ok: true },
  ];
  // Navegador: avanza hasta cada acción y la aplica si es válida.
  let cliente = leido;
  for (const a of plan) {
    if (a.intervalo > cliente.intervalo) cliente = avanzar(cliente, a.intervalo).estado;
    const r = aplicarAccion(cliente, a.accion);
    assert.equal(r.ok, a.ok, `${a.accion.juego} en +${a.intervalo - t}`);
    if (r.ok) cliente = r.estado;
  }
  const ahoraMs = T0 + (t - leido.intervalo + 5 + 2 * ESPERA_MINIMA + 10) * MS_POR_INTERVALO;
  const ahora = Math.floor((ahoraMs - EPOCA_MS) / MS_POR_INTERVALO);
  cliente = avanzar(cliente, ahora).estado;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: plan.map(({ intervalo, accion }) => ({ intervalo, accion })) }, ahoraMs);
  assert.equal(s.rechazadas.length, plan.filter((a) => !a.ok).length);
  assert.equal(s.estado.locales[0].dinero, cliente.locales[0].dinero);
  assert.deepEqual(s.estado.locales[0].minijuegos, cliente.locales[0].minijuegos);
  assert.equal(s.estado.locales[0].minijuegos.hechos, 3);
  assert.equal(s.estado.locales[0].minijuegos.ultimo, t + 5 + 2 * ESPERA_MINIMA);
});

// ---------- Lógica pura de los minijuegos de la interfaz (sin DOM) ----------
test('cliente: las cuentas siempre se pueden devolver con monedas y billetes', async () => {
  const { generarCobro, DENOMINACIONES, resultadoCliente } = await import('../js/ui/minijuegos/cliente.js');
  let n = 0;
  const r = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
  for (let i = 0; i < 400; i++) {
    const c = generarCobro(r);
    assert.ok(c.paga === 500 || c.paga === 1000);
    assert.ok(c.total >= 110 && c.total < c.paga);
    assert.equal(c.total % 10, 0);
    assert.equal(c.cambio, c.paga - c.total);
    // se puede dar con las denominaciones disponibles (la más pequeña divide a todo)
    let resto = c.cambio;
    for (const d of [...DENOMINACIONES].reverse()) resto -= Math.floor(resto / d) * d;
    assert.equal(resto, 0);
  }
  assert.equal(resultadoCliente(4), 'perfecto');
  assert.equal(resultadoCliente(3), 'bien');
});

test('cocina: puntos por vuelta y resultado final', async () => {
  const { puntosDeVuelta, resultadoCocina } = await import('../js/ui/minijuegos/cocina.js');
  assert.equal(puntosDeVuelta(0.5, 0.5, 0.1), 2);
  assert.equal(puntosDeVuelta(0.59, 0.5, 0.1), 2);
  assert.equal(puntosDeVuelta(0.66, 0.5, 0.1), 1);
  assert.equal(puntosDeVuelta(0.8, 0.5, 0.1), 0);
  assert.equal(resultadoCocina([2, 2, 2]), 'perfecto');
  assert.equal(resultadoCocina([2, 1, 2]), 'bien');
  assert.equal(resultadoCocina([2, 0, 1]), 'bien');
  assert.equal(resultadoCocina([0, 2, 0]), 'fallo');
});

test('camarero: sin empujes ni inclinación la copa no se mueve; inclinar la arrastra hacia ese lado', async () => {
  const { pasoCopa } = await import('../js/ui/minijuegos/camarero.js');
  let c = { b: 0, v: 0 };
  for (let i = 0; i < 60; i++) c = pasoCopa(c, 0, 0, 1 / 60);
  assert.equal(c.b, 0);
  for (let i = 0; i < 60; i++) c = pasoCopa(c, 1, 0, 1 / 60);
  assert.ok(c.b > 0.2);
  let d = { b: 0, v: 0 };
  for (let i = 0; i < 60; i++) d = pasoCopa(d, 0, -1, 1 / 60);
  assert.ok(d.b < 0);
});

test('sartén: el fuego crece solo y cada vez más deprisa', async () => {
  const { crecerFuego } = await import('../js/ui/minijuegos/sarten.js');
  assert.ok(crecerFuego(0.5, 0, 1) > 0.5);
  assert.ok(crecerFuego(0.5, 10, 1) > crecerFuego(0.5, 0, 1));
});
