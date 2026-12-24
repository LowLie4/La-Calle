// Minijuegos propios del comercio, fase C6b (docs/comercio.md, 8.4 y 16): reponer, escáner, fruta y carritos. Solo la lógica pura
// (sin DOM), el registro en la simulación, la validación por línea (navegador y servidor) y las listas de interfaz y simulación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, statsIniciales } from '../js/sim/estado.js';
import { aplicarAccion } from '../js/sim/acciones.js';
import { crearLocal, escalar, multiplicadorLocal } from '../js/sim/local.js';
import { LINEA_COMERCIO } from '../js/sim/datos/prestigio.js';
import { DATOS_NEGOCIOS, datosNegocio } from '../js/sim/datos/negocios.js';
import {
  MINIJUEGOS, IDS_MINIJUEGOS, MINIJUEGOS_PROPIOS_COMERCIO, MAX_POR_DIA, ESPERA_MINIMA, BONUS_PERFECTO, recompensaMinijuego, esMinijuegoDe,
} from '../js/sim/minijuegos.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { IDS_MINIJUEGOS as IDS_UI, MINIJUEGOS_UI } from '../js/ui/minijuegos/index.js';
import { EFECTOS } from '../js/ui/sonido.js';
import * as reponer from '../js/ui/minijuegos/reponerLogica.js';
import * as escaner from '../js/ui/minijuegos/escanerLogica.js';
import * as fruta from '../js/ui/minijuegos/frutaLogica.js';
import * as carritos from '../js/ui/minijuegos/carritosLogica.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000; // principio de un día de juego
const PROPIOS = ['reponer', 'escaner', 'fruta', 'carritos'];
const DEL_RESTAURANTE = ['lavaplatos', 'cocina', 'camarero', 'cliente', 'suelo', 'sarten'];
const restaurante = () => crearEstado({ semilla: 5, nombre: 'Bar', ahoraMs: T0 });
const tienda = () => {
  const e = crearEstado({ semilla: 5, nombre: 'Tienda', ahoraMs: T0, linea: LINEA_COMERCIO });
  assert.equal(e.locales[0].linea, LINEA_COMERCIO);
  return e;
};
const cobrar = (e, juego, resultado = 'bien') => aplicarAccion(e, { tipo: 'cobrarMinijuego', juego, resultado });
const SEMILLAS = Array.from({ length: 60 }, (_, i) => i * 7919 + 3);

// ---------- Registro y listas ----------

test('los cuatro ids nuevos están en la simulación, con su recompensa base, y no se ha renombrado ninguno', () => {
  assert.deepEqual([...MINIJUEGOS_PROPIOS_COMERCIO], PROPIOS);
  assert.deepEqual(IDS_MINIJUEGOS.slice(0, 6), DEL_RESTAURANTE, 'los seis de siempre, en su orden');
  assert.deepEqual(IDS_MINIJUEGOS.slice(6), PROPIOS);
  assert.deepEqual([MINIJUEGOS.reponer.base, MINIJUEGOS.escaner.base, MINIJUEGOS.fruta.base, MINIJUEGOS.carritos.base], [500, 500, 450, 450]);
});

test('las listas de la interfaz y de la simulación coinciden, y cada minijuego cumple el contrato', () => {
  assert.deepEqual([...IDS_UI].sort(), [...IDS_MINIJUEGOS].sort());
  for (const id of PROPIOS) {
    const ui = MINIJUEGOS_UI[id];
    assert.equal(ui.id, id);
    assert.equal(typeof ui.iniciar, 'function');
    for (const campo of ['nombre', 'icono', 'titulo', 'aviso', 'ayudaste', 'instrucciones', 'instruccionesTactil', 'ancla']) {
      assert.ok(typeof ui[campo] === 'string' && ui[campo].length >= (campo === 'icono' ? 1 : 4), `${id}.${campo}`);
    }
  }
  assert.deepEqual(PROPIOS.map((id) => MINIJUEGOS_UI[id].icono), ['🥫', '📟', '⚖️', '🛒']);
});

test('cada línea tiene sus minijuegos: suelo es de las dos y el resto de una sola', () => {
  const r = DATOS_NEGOCIOS.restaurante.idsMinijuegos;
  const c = DATOS_NEGOCIOS.comercio.idsMinijuegos;
  assert.deepEqual([...r], DEL_RESTAURANTE);
  assert.deepEqual([...c].sort(), ['suelo', ...PROPIOS].sort());
  assert.deepEqual(r.filter((id) => c.includes(id)), ['suelo']);
  // Entre las dos, todos los de la lista, y lo que ofrece la interfaz a cada línea sale de ahí.
  assert.deepEqual([...new Set([...r, ...c])].sort(), [...IDS_MINIJUEGOS].sort());
  const bolita = (linea) => IDS_UI.filter((id) => datosNegocio(crearLocal('X', 0, linea)).idsMinijuegos.includes(id));
  assert.deepEqual(bolita('restaurante'), DEL_RESTAURANTE);
  assert.deepEqual(bolita(LINEA_COMERCIO).sort(), ['suelo', ...PROPIOS].sort());
});

test('los sonidos propios existen', () => {
  for (const s of ['pitido', 'bascula', 'estante', 'encaje']) assert.ok(EFECTOS.includes(s), s);
});

// ---------- Rechazo cruzado por línea ----------

test('en una tienda se cobran los cuatro propios y suelo, y se rechazan los del restaurante', () => {
  const t = tienda();
  for (const id of ['reponer', 'escaner', 'fruta', 'carritos', 'suelo']) {
    const r = cobrar(t, id);
    assert.equal(r.ok, true, id);
    const l = t.locales[0];
    assert.equal(r.estado.locales[0].dinero - l.dinero, recompensaMinijuego(l, id, 'bien'));
    assert.equal(recompensaMinijuego(l, id, 'bien'), escalar(MINIJUEGOS[id].base, multiplicadorLocal(l)));
  }
  for (const id of ['lavaplatos', 'cocina', 'camarero', 'cliente', 'sarten']) {
    assert.deepEqual(cobrar(t, id), { ok: false, error: 'Ese minijuego no existe.' }, id);
    assert.equal(recompensaMinijuego(t.locales[0], id, 'bien'), 0);
  }
});

test('en un restaurante se rechazan los cuatro propios del comercio y siguen cobrándose los suyos', () => {
  const e = restaurante();
  for (const id of PROPIOS) {
    assert.deepEqual(cobrar(e, id), { ok: false, error: 'Ese minijuego no existe.' }, id);
    assert.equal(esMinijuegoDe(e.locales[0], id), false);
    assert.equal(recompensaMinijuego(e.locales[0], id, 'perfecto'), 0);
  }
  for (const id of DEL_RESTAURANTE) assert.equal(cobrar(e, id).ok, true, id);
  // El rechazo no toca nada.
  const antes = structuredClone(e);
  cobrar(e, 'reponer');
  assert.deepEqual(e, antes);
});

test('«perfecto» paga un 50 % más y un resultado raro se rechaza, también con los nuevos', () => {
  const t = tienda();
  const l = t.locales[0];
  for (const id of PROPIOS) {
    const bien = recompensaMinijuego(l, id, 'bien');
    const perfecto = recompensaMinijuego(l, id, 'perfecto');
    assert.equal(perfecto, escalar(Math.floor((MINIJUEGOS[id].base * BONUS_PERFECTO) / 100), multiplicadorLocal(l)));
    assert.ok(perfecto > bien);
    for (const malo of ['fallo', 'oro', null, 7]) assert.equal(cobrar(t, id, malo).ok, false, `${id} ${malo}`);
  }
});

test('el cupo diario y la espera son comunes a todos los minijuegos de la persona', () => {
  let e = tienda();
  const juegos = ['reponer', 'escaner', 'fruta', 'suelo', 'carritos'];
  const dia = 3 * INTERVALOS_POR_DIA;
  for (let k = 0; k < MAX_POR_DIA; k++) {
    e = { ...e, intervalo: dia + k * ESPERA_MINIMA };
    const r = cobrar(e, juegos[k]);
    assert.equal(r.ok, true, juegos[k]);
    e = r.estado;
  }
  assert.equal(e.locales[0].minijuegos.hechos, MAX_POR_DIA);
  const quinto = cobrar({ ...e, intervalo: dia + 4 * ESPERA_MINIMA }, juegos[4]);
  assert.equal(quinto.ok, false);
  assert.match(quinto.error, /Hoy ya has ayudado/);
  const pronto = cobrar({ ...tienda(), intervalo: dia }, 'fruta');
  assert.equal(pronto.ok, true);
  assert.equal(cobrar({ ...pronto.estado, intervalo: dia + 1 }, 'fruta').ok, false, 'ni uno detrás de otro');
  assert.equal(cobrar({ ...pronto.estado, intervalo: (3 + 1) * INTERVALOS_POR_DIA }, 'escaner').ok, true, 'al día siguiente, de nuevo');
});

test('el cupo de una tienda no se reinicia al cambiar de juego y sigue siendo del local', () => {
  const t = { ...tienda(), intervalo: 5 * INTERVALOS_POR_DIA };
  const uno = cobrar(t, 'carritos').estado;
  assert.deepEqual(uno.locales[0].minijuegos, { dia: 5, hechos: 1, ultimo: 5 * INTERVALOS_POR_DIA });
  assert.equal(cobrar({ ...uno, intervalo: uno.intervalo + ESPERA_MINIMA }, 'suelo').estado.locales[0].minijuegos.hechos, 2);
});

// ---------- Servidor ----------

async function calleConTienda() {
  const almacen = crearAlmacenMemoria();
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana', bots: 1 }, T0, 99);
  const id = r.calle.id;
  const { calle: suya } = await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Ultramarinos Beto' }, T0);
  const { estado } = almacen.calles.get(id);
  const viejo = estado.locales[suya.indice];
  const l = crearLocal(viejo.nombre, 0, LINEA_COMERCIO);
  for (const k of ['prestigio', 'racha', 'sabotajes', 'defensas']) if (viejo[k] !== undefined) l[k] = viejo[k];
  l.stats = statsIniciales(estado.intervalo);
  estado.locales[suya.indice] = l;
  return { almacen, id, indice: suya.indice };
}

test('el servidor rehace «cobrarMinijuego» por línea igual que el navegador', async () => {
  const { almacen, id, indice } = await calleConTienda();
  const inicial = (await atender(almacen, 'beto', { op: 'sincronizar', calle: id, acciones: [] }, T0)).estado;
  const t = inicial.intervalo;
  const mj = (juego, resultado = 'bien') => ({ tipo: 'cobrarMinijuego', juego, resultado });
  // Beto (tienda): bien, rechazado por ser del restaurante, bien con otro propio, rechazado por la espera, bien con suelo.
  const planBeto = [
    { intervalo: t + 3, accion: mj('reponer'), ok: true },
    { intervalo: t + 4, accion: mj('cocina'), ok: false },
    { intervalo: t + 3 + ESPERA_MINIMA, accion: mj('escaner', 'perfecto'), ok: true },
    { intervalo: t + 3 + ESPERA_MINIMA + 1, accion: mj('fruta'), ok: false },
    { intervalo: t + 3 + 2 * ESPERA_MINIMA, accion: mj('carritos'), ok: true },
    { intervalo: t + 3 + 3 * ESPERA_MINIMA, accion: mj('suelo'), ok: true },
  ];
  let cliente = structuredClone(inicial);
  for (const a of planBeto) {
    if (a.intervalo > cliente.intervalo) cliente = avanzar(cliente, a.intervalo).estado;
    const r = aplicarAccion(cliente, a.accion, indice);
    assert.equal(r.ok, a.ok, `${a.accion.juego} en +${a.intervalo - t}`);
    if (r.ok) cliente = r.estado;
  }
  const ultimo = planBeto.at(-1).intervalo;
  cliente = avanzar(cliente, ultimo + 5).estado;
  const ahoraMs = T0 + (ultimo + 5 - inicial.intervalo) * MS_POR_INTERVALO;
  const sb = await atender(almacen, 'beto', { op: 'sincronizar', calle: id, acciones: planBeto.map(({ intervalo, accion }) => ({ intervalo, accion })) }, ahoraMs);
  assert.deepEqual(sb.rechazadas.map((x) => x.n), [1, 3]);
  assert.equal(sb.rechazadas[0].motivo, 'Ese minijuego no existe.');
  assert.equal(sb.estado.locales[indice].dinero, cliente.locales[indice].dinero);
  assert.deepEqual(sb.estado.locales[indice].minijuegos, cliente.locales[indice].minijuegos);
  assert.equal(sb.estado.locales[indice].minijuegos.hechos, 4);
  // Ana (restaurante): los propios del comercio se rechazan, los suyos valen.
  const planAna = [
    { intervalo: t + 3, accion: mj('reponer') },
    { intervalo: t + 3, accion: mj('carritos', 'perfecto') },
    { intervalo: t + 3, accion: mj('cocina') },
  ];
  const sa = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: planAna }, ahoraMs);
  assert.deepEqual(sa.rechazadas.map((x) => [x.n, x.motivo]), [[0, 'Ese minijuego no existe.'], [1, 'Ese minijuego no existe.']]);
  assert.equal(sa.estado.locales[0].minijuegos.hechos, 1);
});

// ---------- Lógica pura: reponer ----------

test('reponer: baldas, remesa y semilla', () => {
  assert.ok(Object.isFrozen(reponer.DIFICULTAD));
  assert.equal(reponer.SECCIONES.length, 6);
  assert.equal(new Set(reponer.SECCIONES.map((s) => s.simbolo)).size, 6, 'cada sección, su símbolo');
  assert.equal(new Set(reponer.SECCIONES.map((s) => s.color)).size, 6, 'y su color');
  for (const semilla of SEMILLAS) {
    const j = reponer.crearJuego({ semilla });
    assert.equal(j.baldas.length, reponer.DIFICULTAD.baldas);
    assert.equal(new Set(j.baldas.map((b) => b.id)).size, j.baldas.length);
    assert.equal(j.total, reponer.DIFICULTAD.productos);
    const cuenta = new Array(j.baldas.length).fill(0);
    for (const p of j.cola) { cuenta[p.balda] += 1; assert.ok(reponer.SECCIONES.find((s) => s.id === j.baldas[p.balda].id).productos.some((q) => q.icono === p.icono)); }
    assert.ok(cuenta.every((c) => c === reponer.DIFICULTAD.productos / reponer.DIFICULTAD.baldas), 'la misma cantidad para cada balda');
    assert.deepEqual(reponer.crearJuego({ semilla }).cola, j.cola, 'misma semilla, misma remesa');
  }
  assert.notDeepEqual(reponer.crearJuego({ semilla: 1 }).cola, reponer.crearJuego({ semilla: 2 }).cola);
});

test('reponer: acertar todas es «perfecto»; con fallos, «bien»; el reloj corre desde la primera pulsación y acabar sin tiempo es «fallo»', () => {
  for (const semilla of SEMILLAS) {
    let j = reponer.crearJuego({ semilla });
    j.avanzar(100); // sin empezar no corre el reloj
    assert.equal(j.tiempo, reponer.DIFICULTAD.tiempo);
    assert.equal(j.resultado(), null);
    while (!j.terminado) { assert.equal(j.colocar(j.actual.balda), 'bien'); j.avanzar(0.8); }
    assert.equal(j.estado, 'ganado');
    assert.equal(j.resultado(), 'perfecto');
    assert.equal(j.hechos, j.total);
    assert.equal(j.colocar(0), null);

    j = reponer.crearJuego({ semilla });
    for (let i = 0; i < 3; i++) assert.equal(j.colocar((j.actual.balda + 1) % j.baldas.length), 'mal');
    assert.equal(j.fallos, 3);
    assert.equal(j.hechos, 0, 'un fallo no avanza');
    assert.equal(j.tiempo, reponer.DIFICULTAD.tiempo - 3 * reponer.DIFICULTAD.penalizacion);
    while (!j.terminado) { j.colocar(j.actual.balda); j.avanzar(0.5); }
    assert.equal(j.resultado(), 'bien');

    j = reponer.crearJuego({ semilla });
    j.colocar(j.actual.balda);
    j.avanzar(reponer.DIFICULTAD.tiempo + 1);
    assert.equal(j.estado, 'perdido');
    assert.equal(j.resultado(), 'fallo');
    assert.equal(j.colocar(j.actual.balda), null);

    j = reponer.crearJuego({ semilla }); // tantos fallos que se acaba el tiempo
    const n = Math.ceil(reponer.DIFICULTAD.tiempo / reponer.DIFICULTAD.penalizacion);
    for (let i = 0; i < n; i++) j.colocar((j.actual.balda + 1) % j.baldas.length);
    assert.equal(j.resultado(), 'fallo');
  }
});

test('reponer: una balda que no existe no hace nada', () => {
  const j = reponer.crearJuego({ semilla: 1 });
  for (const k of [-1, 4, 1.5, '1', null, undefined]) assert.equal(j.colocar(k), null);
  assert.equal(j.empezado, false);
});

// ---------- Lógica pura: escáner ----------

/** Un jugador que pulsa cuando el artículo más adelantado de la zona está cerca del centro (o a punto de salir de ella). */
function jugarEscaner(semilla, tactil = false) {
  const j = escaner.crearJuego({ semilla, tactil });
  for (let n = 0; !j.terminado && n < 20000; n++) {
    j.avanzar(1 / 60);
    const dentro = j.articulos.filter((a) => !a.escaneado && !a.perdido && a.x >= j.zona.desde && a.x <= j.zona.hasta);
    if (dentro.length && Math.abs(dentro[0].x - j.zona.centro) < 0.02) j.escanear();
  }
  return j;
}

test('escáner: contrato de la cinta, la zona y los artículos', () => {
  assert.ok(Object.isFrozen(escaner.DIFICULTAD));
  for (const semilla of SEMILLAS) {
    const j = escaner.crearJuego({ semilla });
    assert.equal(j.articulos.length, escaner.DIFICULTAD.articulos);
    assert.ok(j.zona.desde > 0 && j.zona.hasta < 1);
    for (let k = 1; k < j.articulos.length; k++) assert.ok(j.articulos[k].salida > j.articulos[k - 1].salida, 'salen en orden');
    for (const a of j.articulos) assert.match(a.codigo, /^\d{8}$/);
    assert.deepEqual(escaner.crearJuego({ semilla }).articulos, j.articulos, 'determinista');
  }
  const ancha = escaner.crearJuego({ semilla: 1, tactil: true }).zona;
  const normal = escaner.crearJuego({ semilla: 1 }).zona;
  assert.ok(ancha.hasta - ancha.desde > (normal.hasta - normal.desde) * 1.2, 'con el dedo la zona es más ancha');
});

test('escáner: pulsando en su sitio, una vez por artículo, es «perfecto» (con ratón y con dedo)', () => {
  for (const semilla of SEMILLAS) {
    for (const tactil of [false, true]) {
      const j = jugarEscaner(semilla, tactil);
      assert.equal(j.estado, 'ganado', `semilla ${semilla}`);
      assert.equal(j.fallos, 0);
      assert.equal(j.escaneados, j.total);
      assert.equal(j.resultado(), 'perfecto');
    }
  }
});

test('escáner: pulsar con la zona vacía, repetir y dejar pasar son fallos; con demasiados, «fallo»', () => {
  for (const semilla of SEMILLAS) {
    // Nada en la zona.
    let j = escaner.crearJuego({ semilla });
    assert.equal(j.escanear(), 'vacio');
    assert.equal(j.fallos, 1);
    // Un artículo en la zona: la primera vale y la segunda es «repetido».
    j = escaner.crearJuego({ semilla });
    while (!j.articulos[0].x || j.articulos[0].x < j.zona.centro) j.avanzar(0.01);
    assert.equal(j.escanear(), 'ok');
    assert.equal(j.escanear(), 'repetido');
    assert.equal(j.fallos, 1);
    assert.equal(j.escaneados, 1);
    // Mirar sin hacer nada: se cuelan todos y es «fallo».
    j = escaner.crearJuego({ semilla });
    for (let n = 0; !j.terminado && n < 20000; n++) j.avanzar(1 / 30);
    assert.equal(j.estado, 'perdido');
    assert.equal(j.resultado(), 'fallo');
    assert.equal(j.escanear(), null);
    // Aporrear el botón: más de `maxFallos` fallos.
    j = escaner.crearJuego({ semilla });
    for (let n = 0; !j.terminado && n < 20000; n++) { j.avanzar(1 / 60); j.escanear(); }
    assert.equal(j.resultado(), 'fallo');
  }
});

test('escáner: con dos artículos juntos cada pulsación lee uno distinto, y dos fallos todavía dan «bien»', () => {
  const D = escaner.DIFICULTAD;
  const cabenDos = (j) => j.articulos.findIndex((a, k) => k > 0 && (a.salida - j.articulos[k - 1].salida) * D.velocidad < (j.zona.hasta - j.zona.desde) * 0.9);
  const semilla = SEMILLAS.find((s) => cabenDos(escaner.crearJuego({ semilla: s })) > 0);
  assert.notEqual(semilla, undefined, 'hay partidas con artículos pegados');
  const j = escaner.crearJuego({ semilla });
  const par = cabenDos(j);
  // Se avanza hasta que el artículo de atrás entra en la zona con el de delante todavía dentro.
  for (let n = 0; n < 40000 && !(j.articulos[par].x >= j.zona.desde && j.articulos[par - 1].x <= j.zona.hasta && !j.articulos[par - 1].perdido); n++) {
    j.avanzar(0.002);
    // Los anteriores al par se escanean a su paso para no acumular fallos.
    for (const a of j.articulos.slice(0, par - 1)) if (!a.escaneado && !a.perdido && a.x >= j.zona.desde && a.x <= j.zona.hasta) j.escanear();
  }
  const delante = j.articulos[par - 1];
  const detras = j.articulos[par];
  assert.ok(detras.x >= j.zona.desde && delante.x <= j.zona.hasta, 'los dos están dentro de la zona');
  assert.equal(j.fallos, 0);
  assert.equal(j.escanear(), 'ok');
  assert.equal(delante.escaneado, true, 'primero se lee el más adelantado');
  assert.equal(detras.escaneado, false);
  assert.equal(j.escanear(), 'ok');
  assert.equal(detras.escaneado, true);
  assert.equal(j.fallos, 0);
  // Dos fallos y todo escaneado: «bien» (ya no es «perfecto»).
  const p = escaner.crearJuego({ semilla: 11 });
  p.escanear(); p.escanear();
  for (let n = 0; !p.terminado && n < 20000; n++) {
    p.avanzar(1 / 60);
    const d = p.articulos.filter((a) => !a.escaneado && !a.perdido && a.x >= p.zona.desde && a.x <= p.zona.hasta);
    if (d.length && Math.abs(d[0].x - p.zona.centro) < 0.02) p.escanear();
  }
  assert.equal(p.fallos, 2);
  assert.equal(p.resultado(), 'bien');
});

// ---------- Lógica pura: fruta ----------

/** Un jugador que echa de golpe hasta acercarse, suelta y afina a toques. */
function jugarFruta(semilla) {
  const j = fruta.crearJuego({ semilla });
  for (let n = 0; !j.terminado && n < 200000; n++) {
    const falta = j.pedido.gramos - Math.round(j.peso);
    if (Math.abs(falta) <= 3) { j.soltar(); j.entregar(); continue; }
    if (falta > 150) {
      if (!j.cayendo) j.empujar(1);
      j.avanzar(1 / 60);
    } else {
      j.soltar();
      j.empujar(falta > 0 ? 1 : -1);
      j.soltar();
    }
  }
  return j;
}

test('fruta: pedidos, rampa del flujo y semilla', () => {
  assert.ok(Object.isFrozen(fruta.DIFICULTAD));
  const D = fruta.DIFICULTAD;
  assert.equal(fruta.flujoDe(0), 0);
  assert.equal(fruta.flujoDe(D.retardo), 0);
  assert.ok(fruta.flujoDe(D.retardo + 0.1) >= D.flujo[0]);
  assert.equal(fruta.flujoDe(100), D.flujo[1]);
  assert.ok(fruta.flujoDe(D.retardo + 0.5) < fruta.flujoDe(D.retardo + 1), 'cada vez más deprisa');
  for (const semilla of SEMILLAS) {
    const j = fruta.crearJuego({ semilla });
    assert.equal(j.pedidos.length, D.clientes);
    j.pedidos.forEach((p, k) => {
      assert.equal(p.gramos % D.paso, 0);
      assert.ok(p.gramos >= D.pedidos[k][0] && p.gramos <= D.pedidos[k][1] && p.gramos <= D.maximo);
      if (k > 0) assert.notEqual(p.icono, j.pedidos[k - 1].icono, 'no repite fruta seguida');
    });
    assert.deepEqual(fruta.crearJuego({ semilla }).pedidos, j.pedidos);
  }
});

test('fruta: servir bien a los tres clientes es «perfecto»', () => {
  for (const semilla of SEMILLAS) {
    const j = jugarFruta(semilla);
    assert.equal(j.estado, 'ganado', `semilla ${semilla}`);
    assert.equal(j.resultado(), 'perfecto');
    assert.equal(j.fallos, 0);
    assert.equal(j.pedido, null);
  }
});

test('fruta: toque suma 5 g, mantener acelera, y la báscula no pasa de sus límites', () => {
  const D = fruta.DIFICULTAD;
  const j = fruta.crearJuego({ semilla: 4 });
  j.empujar(1); j.soltar();
  assert.equal(j.peso, D.pasoToque);
  j.empujar(-1); j.soltar();
  assert.equal(j.peso, 0);
  j.empujar(-1); j.soltar();
  assert.equal(j.peso, 0, 'no baja de cero');
  j.empujar(1);
  const a = j.peso;
  j.avanzar(D.retardo / 2);
  assert.equal(j.peso, a, 'antes del retardo no cae más');
  let anterior = j.peso;
  let paso = 0;
  for (let k = 0; k < 90; k++) { j.avanzar(1 / 60); const ahora = j.peso - anterior; assert.ok(ahora >= paso - 1e-9, 'cae cada vez más deprisa'); paso = ahora; anterior = j.peso; }
  for (let k = 0; k < 6000 && !j.terminado; k++) j.avanzar(1 / 60);
  assert.ok(j.peso <= D.maximo);
  assert.equal(j.empujar(2), undefined);
});

test('fruta: pasarse da un segundo intento; el segundo fallo y el tiempo son «fallo»; un cliente servido a la segunda no es «perfecto»', () => {
  const D = fruta.DIFICULTAD;
  let j = fruta.crearJuego({ semilla: 9 });
  assert.equal(j.entregar(), 'falta', 'con la báscula vacía falta');
  assert.equal(j.intentosQuedan, D.intentos - 1);
  assert.equal(j.entregar(), 'perdido');
  assert.equal(j.resultado(), 'fallo');
  assert.equal(j.entregar(), null);

  j = fruta.crearJuego({ semilla: 9 });
  while (j.peso < j.pedido.gramos + D.tolerancia + 20) { j.empujar(1); j.avanzar(0.05); }
  assert.equal(j.entregar(), 'pasado');
  j.soltar();
  while (Math.round(j.peso) > j.pedido.gramos) { j.empujar(-1); j.soltar(); }
  assert.equal(j.entregar(), 'servido');
  assert.equal(j.cliente, 1);
  // Termina todo bien, pero el primero fue a la segunda: «bien».
  for (let n = 0; !j.terminado && n < 100000; n++) {
    const falta = j.pedido.gramos - Math.round(j.peso);
    if (falta === 0) { j.entregar(); continue; }
    j.soltar(); j.empujar(falta > 0 ? 1 : -1); j.soltar();
  }
  assert.equal(j.resultado(), 'bien');

  j = fruta.crearJuego({ semilla: 9 });
  j.empujar(1); j.soltar();
  j.avanzar(D.tiempoCliente + 1);
  assert.equal(j.ultimo, 'tiempo');
  assert.equal(j.resultado(), 'fallo');

  j = fruta.crearJuego({ semilla: 9 }); // sin tocar la báscula no corre el reloj
  j.avanzar(100);
  assert.equal(j.tiempo, D.tiempoCliente);
  assert.equal(j.terminado, false);
});

test('fruta: dentro de la tolerancia vale, fuera no, y para «perfecto» hay que estar casi exacto', () => {
  const D = fruta.DIFICULTAD;
  const servir = (semilla, dif) => {
    const j = fruta.crearJuego({ semilla });
    while (Math.round(j.peso) < j.pedido.gramos + dif) { j.empujar(1); j.soltar(); }
    return j.entregar();
  };
  assert.equal(servir(3, 0), 'servido');
  assert.equal(servir(3, D.tolerancia), 'servido');
  assert.equal(servir(3, D.tolerancia + 5), 'pasado');
  // Con 20 g de diferencia vale, pero se queda en «bien» aunque lo demás sea exacto.
  const j = fruta.crearJuego({ semilla: 3 });
  const exacto = () => { while (Math.round(j.peso) < j.pedido.gramos) { j.empujar(1); j.soltar(); } };
  while (Math.round(j.peso) < j.pedido.gramos + 20) { j.empujar(1); j.soltar(); }
  assert.equal(j.entregar(), 'servido');
  for (let k = 0; k < 2; k++) { exacto(); assert.equal(j.entregar(), 'servido'); }
  assert.equal(j.resultado(), 'bien');
});

// ---------- Lógica pura: carritos ----------

test('carritos: el aparcamiento siempre tiene solución, es el mismo para la misma semilla y no empieza resuelto', () => {
  assert.ok(Object.isFrozen(carritos.DIFICULTAD));
  for (const semilla of SEMILLAS) {
    const j = carritos.crearJuego({ semilla });
    assert.equal(j.total, carritos.DIFICULTAD.carros);
    assert.ok(j.encajados < j.total, 'no empieza resuelto');
    assert.equal(j.huecos.length, carritos.DIFICULTAD.carros);
    assert.ok(j.huecos.every((h) => h.x === carritos.DIFICULTAD.ancho - 1), 'la fila, en la última columna');
    assert.equal(j.obstaculos.length, carritos.DIFICULTAD.obstaculos);
    const ocupadas = new Set([...j.carros, j.jugador, ...j.obstaculos].map((c) => `${c.x},${c.y}`));
    assert.equal(ocupadas.size, j.total + 1 + j.obstaculos.length, 'nada encima de nada');
    for (const c of [...j.carros, j.jugador]) assert.ok(c.x >= 0 && c.y >= 0 && c.x < j.ancho && c.y < j.alto);
    assert.deepEqual(carritos.crearJuego({ semilla }).solucion, j.solucion);
    // La solución guardada la resuelve (hasta que los carros quedan encajados, que puede ser antes de gastarla entera).
    for (const d of j.solucion) {
      if (j.terminado) break;
      assert.notEqual(j.mover(d), 'bloqueado', `semilla ${semilla}`);
      j.avanzar(0.05);
    }
    assert.equal(j.estado, 'ganado', `semilla ${semilla}`);
    assert.equal(j.encajados, j.total);
    assert.equal(j.resultado(), 'perfecto');
  }
});

test('carritos: se empuja un carro, no dos, y no se atraviesan obstáculos ni bordes', () => {
  const D = carritos.DIFICULTAD;
  const j = carritos.crearJuego({ semilla: 5 });
  // Contra el borde: lo máximo que se puede ir hacia arriba es la fila 0.
  for (let n = 0; n < D.alto + 2; n++) j.mover(0);
  assert.ok(j.jugador.y >= 0);
  assert.equal(j.mover(0) === 'bloqueado' || j.mover(0) === 'mueve' || j.mover(0) === 'empuja', true);
  // Un movimiento imposible no cambia nada ni cuenta como paso.
  const k = carritos.crearJuego({ semilla: 5 });
  for (let n = 0; n < 40; n++) {
    const antes = JSON.stringify([k.jugador, k.carros, k.pasos]);
    const r = k.mover(n % 4);
    if (r === 'bloqueado') assert.equal(JSON.stringify([k.jugador, k.carros, k.pasos]), antes);
    if (k.terminado) break;
  }
  for (const malo of [-1, 4, 1.5, '1', null]) assert.equal(carritos.crearJuego({ semilla: 5 }).mover(malo), null);
});

test('carritos: deshacer y reiniciar devuelven el aparcamiento tal cual, y reiniciar quita el «perfecto»', () => {
  for (const semilla of SEMILLAS.slice(0, 25)) {
    const j = carritos.crearJuego({ semilla });
    const foto = () => JSON.stringify([j.jugador, j.carros]);
    const ini = foto();
    for (const d of j.solucion.slice(0, 12)) if (!j.terminado) j.mover(d);
    while (j.deshacer());
    assert.equal(foto(), ini);
    assert.equal(j.pasos, 0);
    assert.equal(j.deshacer(), false);
    j.mover(j.solucion[0]);
    assert.equal(j.reiniciar(), true);
    assert.equal(foto(), ini);
    assert.equal(j.reinicios, 1);
    for (const d of j.solucion) { if (j.terminado) break; j.mover(d); j.avanzar(0.05); }
    assert.equal(j.resultado(), 'bien', 'con un reinicio ya no es «perfecto»');
  }
});

test('carritos: lento es «bien», sin tiempo es «fallo» y el reloj corre desde el primer movimiento', () => {
  const D = carritos.DIFICULTAD;
  let j = carritos.crearJuego({ semilla: 8 });
  j.avanzar(1000);
  assert.equal(j.segundos, 0);
  j.mover(j.solucion[0]);
  j.avanzar(D.perfectoSegundos + 1); // pasado el tiempo del «perfecto», pero sobrado de tiempo
  for (const d of j.solucion.slice(1)) { if (j.terminado) break; j.mover(d); }
  assert.equal(j.estado, 'ganado');
  assert.equal(j.resultado(), 'bien');
  j = carritos.crearJuego({ semilla: 8 });
  j.mover(j.solucion[0]);
  j.avanzar(D.tiempo + 1);
  assert.equal(j.estado, 'perdido');
  assert.equal(j.resultado(), 'fallo');
  assert.equal(j.mover(0), null);
  assert.equal(j.deshacer(), false);
});

test('carritos: el aparcamiento que no es trivial tiene que pedir varios movimientos', () => {
  for (const semilla of SEMILLAS) {
    const j = carritos.crearJuego({ semilla });
    assert.ok(j.solucion.length >= 6, `semilla ${semilla}: ${j.solucion.length}`);
  }
});

test('reponer: las baldas van en dos columnas y apiladas, para que en el móvil no haya que deslizar de lado', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../css/estilo.css', import.meta.url), 'utf8');
  assert.match(css, /\.mj-baldas \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.mj-balda \{[^}]*display: flex;[^}]*flex-direction: column/, 'sin display:flex el flex-direction no vale y todo sale en una fila');
  const js = readFileSync(new URL('../js/ui/minijuegos/reponer.js', import.meta.url), 'utf8');
  assert.ok(!/[▮▯]/.test(js), 'esos cuadros no están en la tipografía y salen como cajitas vacías');
});
