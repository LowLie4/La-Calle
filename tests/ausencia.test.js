// Sin ti el servicio rinde menos (js/sim/ausencia.js): la misma cuenta en solitario, en el servidor y en la copia
// del navegador de una calle con amigos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import {
  FACTOR_AUSENCIA, GRACIA_INTERVALOS, gananciaAusente, netoConAusencia, presente,
} from '../js/sim/ausencia.js';
import { ponerseAlDia, limiteIntervalos, marcarPresencia, avanzarCalle } from '../js/sim/sinConexion.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { aplicarAccion } from '../js/sim/acciones.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { crearPartidaEnLinea } from '../js/red/enLinea.js';
import { EPOCA_MS, INTERVALOS_POR_HORA_REAL, msDesdeIntervalo } from '../js/sim/tiempo.js';

const HORA = 3600000;
const T0 = EPOCA_MS + 400 * 24 * HORA + 13 * HORA; // un día cualquiera a mediodía (hora real)
const solo = (bots = 0) => crearEstado({ semilla: 5, nombre: 'Prueba', ahoraMs: T0, bots });
const dineroDe = (e) => e.locales[e.jugador].dinero;
/** El estado sin los campos de presencia que solo cambian según quién lo calcula (servidor o solitario). */
const sinPresencia = (e, quitar = ['abiertoHasta', 'presenteHasta', 'netoAusente']) => ({
  ...e,
  jugador: 0,
  locales: e.locales.map((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !quitar.includes(k)))),
});

test('la cuenta de la ausencia: de lo ganado queda el FACTOR_AUSENCIA %, las pérdidas enteras', () => {
  assert.ok(FACTOR_AUSENCIA > 0 && FACTOR_AUSENCIA < 100);
  assert.equal(GRACIA_INTERVALOS, INTERVALOS_POR_HORA_REAL);
  assert.equal(gananciaAusente(1000), (1000 * FACTOR_AUSENCIA) / 100);
  assert.equal(gananciaAusente(-1000), -1000);
  assert.equal(gananciaAusente(0), 0);
  // Intervalo a intervalo: primero pierde 100 (se paga entero) y luego gana 600; en total gana 500 sin recortar.
  const l = { presenteHasta: 10 };
  assert.equal(presente(l, 9), true);
  assert.equal(netoConAusencia(l, 9, 50), 50, 'presente: cobra entero');
  assert.equal(l.netoAusente, undefined);
  assert.equal(netoConAusencia(l, 10, -100), -100);
  assert.equal(l.netoAusente, -100);
  const segundo = netoConAusencia(l, 11, 600);
  assert.equal(-100 + segundo, gananciaAusente(500), 'al final de la ausencia: el % de la ganancia neta');
  // Vuelve el dueño: se cobra entero y se borra la cuenta.
  l.presenteHasta = 20;
  assert.equal(netoConAusencia(l, 12, 70), 70);
  assert.equal(l.netoAusente, undefined);
  // Sin presenteHasta (solitario jugando, bots): siempre presente.
  assert.equal(presente({}, 1e9), true);
});

test('marcarPresencia abre el local su límite y cuenta la gracia; nunca acorta', () => {
  const l = solo().locales[0];
  marcarPresencia(l, 1000);
  assert.equal(l.abiertoHasta, 1000 + limiteIntervalos(l));
  assert.equal(l.presenteHasta, 1000 + GRACIA_INTERVALOS);
  marcarPresencia(l, 500);
  assert.equal(l.abiertoHasta, 1000 + limiteIntervalos(l));
  assert.equal(l.presenteHasta, 1000 + GRACIA_INTERVALOS);
});

test('da igual en cuántos tramos se simule una ausencia (servidor y navegador coinciden)', () => {
  const e = solo(2);
  marcarPresencia(e.locales[0], e.intervalo);
  const fin = e.intervalo + 3 * INTERVALOS_POR_HORA_REAL;
  const uno = avanzar(e, fin).estado;
  let partes = e;
  for (const corte of [e.intervalo + 7, e.intervalo + GRACIA_INTERVALOS, e.intervalo + GRACIA_INTERVALOS + 1, e.intervalo + 1500, fin]) {
    partes = avanzar(partes, corte).estado;
  }
  assert.deepEqual(partes, uno);
  assert.ok(uno.locales[0].netoAusente !== undefined, 'lleva la cuenta de la ausencia');
});

test('solitario: la primera hora fuera no se recorta (igual que jugar)', () => {
  const e = solo(2);
  const ahora = msDesdeIntervalo(e.intervalo) + HORA;
  const { estado, resumen } = ponerseAlDia(e, ahora);
  assert.equal(resumen.recorte, 0);
  assert.deepEqual(estado, avanzar(e, e.intervalo + INTERVALOS_POR_HORA_REAL).estado);
  const l = estado.locales[0];
  assert.equal(l.abiertoHasta, undefined, 'en solitario no quedan campos de la ausencia');
  assert.equal(l.presenteHasta, undefined);
  assert.equal(l.netoAusente, undefined);
});

test('solitario: pasada la gracia se gana el FACTOR_AUSENCIA % y el resumen lo cuenta', () => {
  const e = solo(2);
  const inicio = e.intervalo;
  const limite = limiteIntervalos(e.locales[0]); // 4 h
  const { estado, resumen } = ponerseAlDia(e, msDesdeIntervalo(inicio) + 10 * HORA);
  assert.equal(resumen.intervalos, limite);
  assert.equal(resumen.cerrados, 10 * INTERVALOS_POR_HORA_REAL - limite);
  // Lo que se habría ganado jugando: la primera hora entera y, del resto del tiempo abierto, el porcentaje.
  const r1 = dineroDe(avanzar(e, inicio + GRACIA_INTERVALOS).estado) - dineroDe(e);
  const r4 = dineroDe(avanzar(e, inicio + limite).estado) - dineroDe(e);
  assert.ok(r4 - r1 > 0);
  const ganado = dineroDe(estado) - dineroDe(e);
  assert.ok(Math.abs(ganado - (r1 + gananciaAusente(r4 - r1))) <= 3, `${ganado} ≈ ${r1} + ${FACTOR_AUSENCIA} % de ${r4 - r1}`);
  assert.ok(ganado < r4);
  assert.ok(Math.abs(resumen.ingresos - resumen.gastos - resumen.recorte - ganado) <= 2, 'ingresos − gastos − recorte = lo ganado');
  assert.ok(resumen.recorte > 0);
});

test('solitario: las pérdidas no se recortan (no se esquivan los sueldos)', () => {
  const e = solo();
  e.locales[0].niveles.camarero = 10; // sueldos muy por encima de lo que factura un bar recién abierto
  e.locales[0].niveles.jefe = 5;
  const inicio = e.intervalo;
  const { estado, resumen } = ponerseAlDia(e, msDesdeIntervalo(inicio) + 3 * HORA);
  const sinRecorte = dineroDe(avanzar(e, inicio + 3 * INTERVALOS_POR_HORA_REAL).estado);
  assert.ok(sinRecorte < dineroDe(e), 'pierde dinero');
  assert.ok(Math.abs(dineroDe(estado) - sinRecorte) <= 1);
  assert.ok(Math.abs(resumen.recorte) < 1, 'nada recortado (salvo redondeos de coma flotante)');
});

test('los bots no se penalizan', () => {
  const e = solo(5);
  const objetivo = msDesdeIntervalo(e.intervalo) + 3 * HORA;
  const { estado } = ponerseAlDia(e, objetivo);
  // Referencia: la misma ausencia sin recorte (solo el cierre por el límite).
  const ref = structuredClone(e);
  ref.locales[0].abiertoHasta = e.intervalo + limiteIntervalos(e.locales[0]);
  const sin = avanzarCalle(ref, e.intervalo + 3 * INTERVALOS_POR_HORA_REAL).estado;
  estado.locales.forEach((l, k) => {
    if (!l.bot) return;
    assert.equal(l.presenteHasta, undefined);
    assert.equal(l.netoAusente, undefined);
    assert.equal(l.dinero, sin.locales[k].dinero, `${l.nombre} gana lo mismo`);
  });
  assert.ok(dineroDe(estado) < dineroDe(sin), 'el jugador sí gana menos');
});

async function calleSola() {
  const almacen = crearAlmacenMemoria();
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 0 }, T0, 4321);
  return { almacen, r, id: r.calle.id };
}

async function sincronizarHasta(almacen, id, ahoraMs, extra = {}) {
  let s;
  do s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [], ...extra }, ahoraMs);
  while (s.pendiente);
  return s;
}

test('solitario y servidor dan lo mismo tras una ausencia (dentro y fuera del límite)', async () => {
  for (const horas of [3, 10]) {
    const { almacen, r, id } = await calleSola();
    const ahoraMs = T0 + horas * HORA;
    const s = await sincronizarHasta(almacen, id, ahoraMs);
    // La misma calle jugada en solitario: sin los campos que pone el servidor.
    const enSolitario = ponerseAlDia(sinPresencia(r.estado), ahoraMs);
    assert.ok(enSolitario.resumen.recorte > 0);
    assert.deepEqual(sinPresencia(s.estado), sinPresencia(enSolitario.estado), `${horas} h fuera`);
    // Al volver, el servidor te marca presente desde ahora.
    const l = s.estado.locales[0];
    assert.equal(l.presenteHasta, s.estado.intervalo + GRACIA_INTERVALOS);
    assert.equal(l.abiertoHasta, s.estado.intervalo + limiteIntervalos(l));
  }
});

test('el servidor no abre el local durante la ausencia más allá de su límite', async () => {
  const { almacen, r, id } = await calleSola();
  const limite = limiteIntervalos(r.estado.locales[0]);
  const a = await sincronizarHasta(almacen, id, T0 + msDesdeIntervalo(limite) - EPOCA_MS);
  const clientesAlCerrar = a.estado.locales[0].stats.clientesTotales;
  const otro = await calleSola();
  const b = await sincronizarHasta(otro.almacen, otro.id, T0 + 12 * HORA);
  assert.equal(b.estado.locales[0].stats.clientesTotales, clientesAlCerrar, 'cerrado desde que pasó el límite');
});

test('la predicción del navegador tras una ausencia coincide con el servidor', async () => {
  const { almacen, r, id } = await calleSola();
  const ahoraMs = T0 + 3 * HORA;
  const prediccion = ponerseAlDia(r.estado, ahoraMs); // con el abiertoHasta y el presenteHasta del servidor
  const s = await sincronizarHasta(almacen, id, ahoraMs);
  assert.deepEqual(sinPresencia(s.estado, ['abiertoHasta', 'presenteHasta']), sinPresencia(prediccion.estado, ['abiertoHasta', 'presenteHasta']));
  assert.equal(s.estado.locales[0].dinero, prediccion.estado.locales[0].dinero);
});

test('quien sigue con el juego a la vista no se penaliza; con la pestaña oculta, sí', async () => {
  const sin = sinPresencia(structuredClone((await calleSola()).r.estado));
  const referencia = avanzar(sin, sin.intervalo + 3 * INTERVALOS_POR_HORA_REAL).estado;
  // A la vista: sincroniza cada media hora (sin hacer nada) y gana como jugando.
  const vista = await calleSola();
  let s;
  for (let k = 1; k <= 6; k++) s = await sincronizarHasta(vista.almacen, vista.id, T0 + k * HORA / 2);
  assert.equal(s.estado.locales[0].netoAusente, undefined);
  assert.equal(s.estado.locales[0].dinero, referencia.locales[0].dinero);
  // Oculta: las mismas sincronizaciones no cuentan como estar; da lo mismo que una ausencia de 3 h seguidas.
  const oculta = await calleSola();
  let o;
  for (let k = 1; k <= 6; k++) o = await sincronizarHasta(oculta.almacen, oculta.id, T0 + k * HORA / 2, { presente: false });
  const ausente = ponerseAlDia(oculta.r.estado, T0 + 3 * HORA).estado;
  assert.deepEqual(sinPresencia(o.estado, []), sinPresencia(ausente, []));
  assert.ok(o.estado.locales[0].dinero < referencia.locales[0].dinero);
});

test('en línea: volver, predecir, hacer algo y sincronizar deja el navegador igual que el servidor', async () => {
  const { almacen, r } = await calleSola();
  const reloj = { ahora: T0 + 3 * HORA };
  const m = new Map();
  const partida = crearPartidaEnLinea({
    calle: r.calle,
    llamar: (p) => atender(almacen, 'ana', structuredClone(p), reloj.ahora),
    almacen: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) },
  });
  // Lo que hace la página al volver: ponerse al día (resumen) y, enseguida, comprar algo (marcándose presente).
  let estado = ponerseAlDia(r.estado, reloj.ahora).estado;
  const { conPresencia } = await import('../js/red/enLinea.js');
  const x = aplicarAccion(conPresencia(estado), { tipo: 'comprarMejora', id: 'rotulo' });
  assert.equal(x.ok, true, x.error);
  estado = x.estado;
  partida.anotar(estado.intervalo, { tipo: 'comprarMejora', id: 'rotulo' });
  const s = await partida.sincronizar();
  assert.equal(s.ok, true);
  assert.deepEqual(s.rechazadas, []);
  // (El registro de la calle lo escribe solo el servidor: se comparan los locales.)
  assert.deepEqual(s.estado.locales, estado.locales);
});

test('migración v9 → v10: el local de una persona en línea cuenta presente hasta su última conexión + la gracia', () => {
  const e = solo(2);
  const v9 = structuredClone(e);
  v9.version = 9;
  const enLinea = structuredClone(v9);
  enLinea.locales[0].abiertoHasta = e.intervalo + 100 + limiteIntervalos(e.locales[0]);
  const m = migrarEstado(9, enLinea);
  assert.equal(m.version, VERSION_ESTADO);
  assert.ok(VERSION_ESTADO >= 10); // las migraciones siguientes (v11: aspecto del local) no tocan la presencia
  assert.equal(m.locales[0].presenteHasta, e.intervalo + 100 + GRACIA_INTERVALOS);
  for (const l of m.locales.filter((x) => x.bot)) assert.equal(l.presenteHasta, undefined);
  // En solitario (sin abiertoHasta) no cambia nada más que la versión.
  assert.deepEqual(migrarEstado(9, structuredClone(v9)), { ...e, version: VERSION_ESTADO });
  assert.equal(migrarEstado(10, structuredClone(e)).version, VERSION_ESTADO);
  assert.equal(migrarEstado(VERSION_ESTADO + 1, structuredClone(e)), null);
});
