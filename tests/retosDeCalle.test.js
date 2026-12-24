// Retos de calle (js/sim/retos.js, js/sim/datos/retos.js, js/ui/textosRetos.js y docs/retos-de-calle.md): la semana, el catálogo, las
// partes y el objetivo, lo que cuenta cada reto, el premio, la regla del anfitrión, quien se va, el servidor y la interfaz sin DOM.
// La tarjeta se mira aquí como texto; cómo se ven las guirnaldas y la estatua se comprueba a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { crearEstado, avanzar, statsIniciales, VERSION_ESTADO } from '../js/sim/estado.js';
import { crearLocal } from '../js/sim/local.js';
import { aplicarAccion, reabrir } from '../js/sim/acciones.js';
import { simularIntervalo } from '../js/sim/intervalo.js';
import { prestigioInicial } from '../js/sim/datos/prestigio.js';
import { ESPERA_REGLA } from '../js/sim/datos/sabotajes.js';
import { estrenarSabotajes } from '../js/sim/sabotajes.js';
import { convertirEnBot } from '../js/sim/expulsion.js';
import { anotar } from '../js/sim/bots.js';
import {
  CLIENTES_LISTON, DIA_REAL, DURA_PREMIO, IDS_RETOS, MIN_PLAZO, PARTE_MINIMA, PASEANTES_PREMIO, PRIMER_LUNES, RETOS, SEMANA,
} from '../js/sim/datos/retos.js';
import {
  almaDe, anotarReto, asegurarReto, empezarReto, factorRetos, finDeSemana, objetivoRedondo, premioActivo, reglaRetos, retoActual,
  retoDeSemana, semanaDe, totalReto,
} from '../js/sim/retos.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, msDesdeIntervalo } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria, vistaPara } from '../servidor/sync.js';
import { crearPartidaEnLinea } from '../js/red/enLinea.js';
import { SITUACIONES_RETO, fijarLocales, forzarReto, quitarRetos } from '../js/dev/herramientas.js';
import { seccionRegla, seccionReto, textoNovedad } from '../js/ui/paneles.js';
import { avisosDeRetos, datosReto, estadoReto, etiquetaAlma, plazoReal, visualRetos } from '../js/ui/textosRetos.js';
import { T } from '../js/textos.js';

const [ANA, BETO, CRIS, BOT] = [0, 1, 2, 3];
const LUNES = PRIMER_LUNES + 10 * SEMANA;
const copia = (x) => structuredClone(x);
const SOLO_ANFITRION = 'Solo el anfitrión puede cambiar las reglas de la calle.';

/** Calle con dos restaurantes y una tienda de personas y un vecino automático detrás, que empieza en el intervalo `i`. */
function calle({ i = LUNES, personas = 3, semilla = 7, jugador = ANA } = {}) {
  const e = crearEstado({ semilla, nombre: 'Casa Ana', ahoraMs: msDesdeIntervalo(i), bots: 1 });
  [['Bar Beto', 'restaurante'], ['Tienda Cris', 'comercio']].slice(0, personas - 1).forEach(([nombre, linea], n) => {
    const l = crearLocal(nombre, 0, linea);
    l.prestigio = prestigioInicial();
    l.stats = statsIniciales(e.intervalo);
    estrenarSabotajes(l, e.intervalo);
    e.locales.splice(1 + n, 0, l);
  });
  e.jugador = jugador;
  return e;
}
const pasar = (e, n) => avanzar(e, e.intervalo + n).estado;
const bien = (r) => { assert.equal(r.ok, true, r.error); return r.estado; };
const configurar = (e, activos, de = ANA) => aplicarAccion(e, { tipo: 'configurarRetos', activos }, de);
const actual = (e) => e.barrio.retos?.actual ?? null;
/** La calle con el reto `id` recién empezado por las tres personas. */
function conReto(id, opciones) {
  const e = calle(opciones);
  empezarReto(e, id, e.locales.map((_, k) => k).filter((k) => !e.locales[k].bot), e.intervalo);
  return e;
}
/** Resultado de un intervalo para anotarReto sin simular: lo de cada local (lo que falte, a cero). */
const resultados = (e, porLocal = {}) => e.locales.map((_, k) => ({ clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0, ...porLocal[k] }));
const sumas = (e) => actual(e).aportes.map((a) => a.suma);

// ---------- La semana y el catálogo ----------

test('la semana va de lunes a lunes, en UTC, y sale solo del intervalo', () => {
  const lunes = new Date(msDesdeIntervalo(PRIMER_LUNES));
  assert.equal(lunes.toISOString(), '2026-01-05T00:00:00.000Z');
  assert.equal(lunes.getUTCDay(), 1);
  assert.equal(SEMANA, 336 * INTERVALOS_POR_DIA);
  assert.deepEqual([semanaDe(PRIMER_LUNES - 1), semanaDe(PRIMER_LUNES), semanaDe(PRIMER_LUNES + SEMANA - 1), semanaDe(PRIMER_LUNES + SEMANA)], [-1, 0, 0, 1]);
  for (const s of [-1, 0, 7, 300]) assert.equal(semanaDe(finDeSemana(s)), s + 1);
});

test('el reto de la semana sale de la semilla: en 12 semanas salen todos, y nunca dos iguales seguidas', () => {
  assert.equal(IDS_RETOS.length, 12);
  let distintas = 0;
  for (let semilla = 0; semilla < 200; semilla++) {
    const lista = Array.from({ length: 60 }, (_, s) => retoDeSemana(semilla, s));
    assert.deepEqual(lista, Array.from({ length: 60 }, (_, s) => retoDeSemana(semilla, s)));
    for (let c = 0; c < 5; c++) assert.equal(new Set(lista.slice(c * 12, c * 12 + 12)).size, 12, `semilla ${semilla}, ciclo ${c}`);
    for (let s = 1; s < 60; s++) assert.notEqual(lista[s], lista[s - 1], `semilla ${semilla}, semana ${s}`);
    if (lista[0] !== retoDeSemana(semilla + 1, 0)) distintas += 1;
  }
  assert.ok(distintas > 100, 'cada calle tiene los suyos');
  assert.ok(IDS_RETOS.includes(retoDeSemana(5, -1)), 'también antes del primer lunes');
});

test('catálogo: cada reto vale para las dos líneas de negocio y tiene sus textos', () => {
  for (const id of IDS_RETOS) {
    const r = RETOS[id];
    assert.equal(r.id, id);
    if (r.medida === 'clientes') assert.ok(r.porDia.restaurante > 0 && r.porDia.comercio > 0, id);
    else assert.ok(r.porDia > 0 || r.porSemana > 0, id);
    for (const campo of ['icono', 'nombre', 'descripcion']) assert.ok(T.retos.catalogo[id][campo].length > 0, `${id}.${campo}`);
  }
  assert.deepEqual(Object.keys(T.retos.catalogo).sort(), [...IDS_RETOS].sort());
  assert.equal(datosReto('no_existe'), T.retos.desconocido);
  assert.equal(datosReto('constructor'), T.retos.desconocido);
});

test('objetivoRedondo: dos cifras y ceros, a la baja, y nunca cero', () => {
  assert.deepEqual([0, 0.4, 7, 46.9, 99, 100, 147, 12999, 1234567].map(objetivoRedondo), [1, 1, 7, 46, 99, 100, 140, 12000, 1200000]);
});

// ---------- Cuándo hay reto ----------

test('en solitario no hay reto ni se escribe nada, aunque haya vecinos automáticos', () => {
  const e = pasar(crearEstado({ semilla: 3, nombre: 'Sola', ahoraMs: msDesdeIntervalo(LUNES), bots: 5 }), 300);
  assert.equal(Object.hasOwn(e.barrio, 'retos'), false);
  assert.equal(e.version, VERSION_ESTADO);
  assert.ok(e.locales.every((l) => l.retos === undefined));
  assert.equal(seccionReto(e), '');
  assert.equal(estadoReto(e), null);
  assert.deepEqual(avisosDeRetos(e), []);
});

test('con dos personas empieza en el primer intervalo de la semana, con el objetivo de sumar las partes', () => {
  const nueva = calle({ personas: 2 });
  assert.equal(Object.hasOwn(nueva.barrio, 'retos'), false, 'una calle nueva no lleva el campo');
  const e = pasar(nueva, 1);
  const a = actual(e);
  assert.equal(a.id, retoDeSemana(e.semilla, 10));
  assert.deepEqual([a.semana, a.desde, a.hecho, a.otros], [10, LUNES, null, 0]);
  assert.deepEqual(a.aportes.map((x) => x.local), [ANA, BETO], 'el vecino automático no cuenta');
  assert.equal(a.objetivo, objetivoRedondo(a.aportes[0].parte + a.aportes[1].parte));
  assert.deepEqual(reglaRetos(e), { activos: true, cambio: null });
});

test('solo cuentan las personas que han pasado por la calle en la última semana', () => {
  const e = calle();
  const hace = (k, intervalos) => { e.locales[k].presenteHasta = LUNES - intervalos; e.locales[k].abiertoHasta = LUNES + SEMANA; };
  hace(ANA, 10); hace(BETO, SEMANA - 1); hace(CRIS, SEMANA);
  assert.deepEqual(actual(pasar(e, 1)).aportes.map((a) => a.local).slice(0, 2), [ANA, BETO]);
  const partes = (x) => actual(x).aportes.filter((a) => !a.tarde).map((a) => a.local);
  assert.deepEqual(partes(pasar(e, 1)), [ANA, BETO], 'a Cris no se la espera: si abre, suma sin subir el objetivo');
  hace(BETO, SEMANA);
  assert.equal(actual(pasar(e, 1)), null, 'con una sola persona activa no hay reto');
});

test('a mitad de semana se pide en proporción a lo que queda; el último día ya no empieza ninguno', () => {
  const objetivo = (i) => { const e = calle({ i }); empezarReto(e, 'clientes', [ANA, BETO], i); return actual(e).objetivo; };
  assert.ok(Math.abs(objetivo(LUNES + SEMANA / 2) / objetivo(LUNES) - 0.5) < 0.05);
  const fin = LUNES + SEMANA;
  assert.ok(actual(pasar(calle({ i: fin - MIN_PLAZO }), 1)));
  assert.equal(pasar(calle({ i: fin - MIN_PLAZO + 1 }), 1).barrio.retos, undefined);
});

test('la parte de cada uno sale de su local: más negocio y más horas abierto, más parte', () => {
  const e = calle();
  e.locales[BETO].records.mejorDiaClientes = 3000;
  e.locales[CRIS].linea = 'restaurante';
  empezarReto(e, 'clientes', [ANA, BETO], LUNES);
  const [ana, beto] = actual(e).aportes;
  assert.ok(beto.parte > 3 * ana.parte, `${beto.parte} frente a ${ana.parte}`);
  const fijo = calle();
  empezarReto(fijo, 'ayudas', [ANA, BETO], LUNES);
  assert.deepEqual(actual(fijo).aportes.map((a) => a.parte), [RETOS.ayudas.porSemana, RETOS.ayudas.porSemana], 'las ayudas no miran el local');
});

// ---------- Lo que cuenta cada reto ----------

test('clientes por franja, con evento e ingresos: solo suman donde toca, y nunca los vecinos automáticos', () => {
  const probar = (id, franja, evento, r) => {
    const e = conReto(id);
    e.barrio.evento.id = evento;
    anotarReto(e, resultados(e, { [ANA]: r, [BOT]: { clientes: 999, ingresos: 999 } }), LUNES, franja, []);
    assert.equal(actual(e).aportes.length, 3);
    return sumas(e);
  };
  const r = { clientes: 4, ingresos: 700 };
  assert.deepEqual(probar('clientes', 'noche', null, r), [4, 0, 0]);
  assert.deepEqual(probar('ingresos', 'noche', null, r), [700, 0, 0]);
  for (const [id, franja] of [['desayunos', 'desayuno'], ['comidas', 'comida'], ['meriendas', 'merienda'], ['cenas', 'cena']]) {
    assert.deepEqual(probar(id, franja, null, r), [4, 0, 0], id);
    assert.deepEqual(probar(id, 'entrehoras', null, r), [0, 0, 0], id);
  }
  assert.deepEqual(probar('eventos', 'cena', 'fiesta', r), [4, 0, 0]);
  assert.deepEqual(probar('eventos', 'cena', null, r), [0, 0, 0]);
});

test('reseñas buenas y misiones diarias', () => {
  const e = conReto('resenas');
  anotarReto(e, resultados(e, { [ANA]: { resenas: [{ estrellas: 5 }, { estrellas: 4 }, { estrellas: 3 }] } }), LUNES, 'cena', []);
  assert.deepEqual(sumas(e), [2, 0, 0]);
  const d = conReto('diarias');
  anotarReto(d, resultados(d), LUNES, 'cena', [1, undefined, 2]);
  assert.deepEqual(sumas(d), [1, 0, 2]);
});

test('días redondos: suma una vez, justo al pasar de su base', () => {
  const e = conReto('redondos');
  const { base } = actual(e).aportes[0];
  const con = (clientes, hoy) => {
    e.locales[ANA].stats.hoy.clientes = hoy;
    anotarReto(e, resultados(e, { [ANA]: { clientes } }), LUNES, 'cena', []);
    return sumas(e)[0];
  };
  assert.deepEqual([con(5, base - 1), con(5, base + 4), con(5, base + 9)], [0, 1, 1]);
});

test('nadie baja el listón: cuenta al cerrar el día, abierto, con clientes y con su nota de partida', () => {
  const ultimo = LUNES + INTERVALOS_POR_DIA - 1;
  const probar = (i, clientes, nota, extra = {}) => {
    const e = conReto('liston');
    Object.assign(e.locales[ANA].stats.hoy, { clientes, sumaValoraciones: clientes * (actual(e).aportes[0].base + nota) });
    anotarReto(e, resultados(e, { [ANA]: extra }), i, 'cena', []);
    return sumas(e)[0];
  };
  assert.equal(probar(ultimo, 200, 0.1), 1);
  assert.equal(probar(ultimo - 1, 200, 0.1), 0, 'antes de la medianoche, no');
  assert.equal(probar(ultimo, 200, -0.1), 0);
  assert.equal(probar(ultimo, CLIENTES_LISTON - 1, 0.1), 0);
  assert.equal(probar(ultimo, 200, 0.1, { cerrado: true }), 0);
});

test('las ayudas cuentan al cobrar el minijuego, y solo si se cobra', () => {
  const ayudar = (e) => aplicarAccion(e, { tipo: 'cobrarMinijuego', juego: 'suelo', resultado: 'bien' }, BETO);
  const uno = bien(ayudar(conReto('ayudas')));
  assert.deepEqual(sumas(uno), [0, 1, 0]);
  assert.equal(ayudar(uno).ok, false, 'hay que esperar entre dos');
  assert.deepEqual(sumas(bien(ayudar(conReto('clientes')))), [0, 0, 0], 'en otro reto no suman');
  assert.equal(bien(ayudar(calle())).barrio.retos, undefined);
});

test('jugando de verdad, todos los retos avanzan salvo el de las ayudas', () => {
  for (const id of IDS_RETOS) {
    let e = conReto(id);
    for (const a of actual(e).aportes) if (a.base !== undefined) a.base = id === 'liston' ? 1 : 100;
    for (const l of e.locales) if (!l.bot) l.opiniones = undefined;
    actual(e).objetivo = Infinity;
    if (id === 'eventos') while (!e.barrio.evento.id) e = pasar(e, INTERVALOS_POR_DIA);
    e = pasar(e, 2 * INTERVALOS_POR_DIA);
    assert.equal(actual(e).id, id);
    if (id === 'ayudas') assert.equal(totalReto(actual(e)), 0);
    else if (id !== 'resenas') assert.ok(sumas(e).every((s) => s > 0), `${id}: ${sumas(e)}`); // un local recién abierto casi no tiene reseñas buenas
    assert.ok(sumas(e).every(Number.isFinite), id);
  }
});

// ---------- Conseguirlo ----------

/** La calle con el reto `id` a un paso de conseguirse: `partes` es lo que ha puesto cada uno, en tantos por uno de su parte. */
function aPunto(partes = [0.5, 1.5, 0.4], opciones) {
  const e = conReto('clientes', opciones);
  const a = actual(e);
  a.aportes.forEach((x, n) => { x.suma = x.parte * partes[n]; });
  a.objetivo = Math.floor(totalReto(a));
  return e;
}

test('al llegar al objetivo: premio para la calle y «Alma de la calle» para quien más se pasó de su parte', () => {
  const antes = aPunto();
  const e = pasar(antes, 1);
  const { retos } = e.barrio;
  assert.equal(retos.actual.hecho, LUNES);
  assert.deepEqual(retos.premio, { desde: LUNES + 1, hasta: LUNES + 1 + DURA_PREMIO });
  assert.equal(DURA_PREMIO, 2 * DIA_REAL);
  assert.deepEqual([retos.ultimo.hecho, retos.ultimo.semana, retos.hechos], [true, 10, 1]);
  assert.deepEqual(retos.alma, { local: BETO, nombre: 'Bar Beto', semana: 10, hasta: finDeSemana(11) });
  assert.deepEqual(e.locales.map((l) => l.retos), [undefined, { almas: 1 }, undefined, undefined]);
  const noticia = e.registro.filter((r) => r.tipo === 'reto');
  assert.deepEqual(noticia, [{ intervalo: LUNES, local: BETO, tipo: 'reto', id: 'clientes' }]);
  assert.equal(factorRetos(e, LUNES), 1, 'el intervalo en que se consigue ya estaba simulado');
  assert.equal(factorRetos(e, LUNES + 1), PASEANTES_PREMIO);
  assert.equal(factorRetos(e, LUNES + DURA_PREMIO), PASEANTES_PREMIO);
  assert.equal(factorRetos(e, LUNES + 1 + DURA_PREMIO), 1);
  assert.equal(premioActivo(e, LUNES + 1 + DURA_PREMIO), null);
});

test('conseguido, ni sigue sumando ni da otro premio en la semana; el título acaba con la semana siguiente', () => {
  const e = pasar(aPunto(), 1);
  const luego = pasar(e, 500);
  assert.deepEqual(luego.barrio.retos, e.barrio.retos);
  assert.equal(luego.registro.filter((r) => r.tipo === 'reto').length, 1);
  assert.equal(almaDe(e, finDeSemana(11) - 1).local, BETO);
  assert.equal(almaDe(e, finDeSemana(11)), null);
  const lunes = { ...copia(e), intervalo: finDeSemana(10) };
  asegurarReto(lunes, lunes.intervalo);
  assert.equal(actual(lunes).semana, 11);
  assert.equal(actual(lunes).id, retoDeSemana(e.semilla, 11));
  assert.equal(lunes.barrio.retos.ultimo.hecho, true, 'el anterior no se cuenta como perdido');
  assert.equal(almaDe(lunes, lunes.intervalo).local, BETO);
});

test('empate: gana el de menor índice. Y con la última ayuda, el premio empieza ya', () => {
  const e = conReto('ayudas');
  actual(e).aportes.forEach((a, n) => { a.suma = n === 2 ? 0 : 5; });
  actual(e).objetivo = 11;
  const r = bien(aplicarAccion(e, { tipo: 'cobrarMinijuego', juego: 'suelo', resultado: 'bien' }, CRIS));
  assert.equal(r.barrio.retos.alma.local, ANA);
  assert.deepEqual(r.barrio.retos.premio, { desde: LUNES, hasta: LUNES + DURA_PREMIO });
});

test('el premio trae un 5 % más de paseantes a toda la calle, también al vecino automático', () => {
  const con = calle();
  con.barrio.retos = { activos: false, cambio: null, actual: null, ultimo: null, premio: { desde: LUNES, hasta: LUNES + DURA_PREMIO }, alma: null, hechos: 1 };
  const sin = copia(con);
  sin.barrio.retos.premio = null;
  const dia = (e) => avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado.locales.map((l) => l.stats.hoy.clientes + l.stats.hoy.perdidos);
  const [a, b] = [dia(con), dia(sin)];
  a.forEach((x, k) => assert.ok(x > b[k] * 1.02 && x < b[k] * 1.09, `local ${k}: ${x} frente a ${b[k]}`));
});

test('sin llegar no pasa nada: se apunta el fallo, sin premio ni castigo ni noticia, y hay otro reto', () => {
  const e = conReto('clientes');
  actual(e).aportes[0].suma = 10;
  e.intervalo = finDeSemana(10);
  const dinero = e.locales.map((l) => l.dinero);
  asegurarReto(e, e.intervalo);
  const { retos } = e.barrio;
  assert.deepEqual([retos.ultimo.hecho, retos.ultimo.total, retos.premio, retos.alma, retos.hechos], [false, 10, null, null, 0]);
  assert.equal(retos.actual.semana, 11);
  assert.deepEqual(e.locales.map((l) => l.dinero), dinero);
  assert.equal(e.registro.length, 0);
});

test('mientras no se consigue, el reto no cambia nada de la partida: con y sin él, los mismos locales', () => {
  const con = calle();
  const sin = copia(con);
  sin.barrio.retos = { activos: false, cambio: null, actual: null, ultimo: null, premio: null, alma: null, hechos: 0 };
  const [a, b] = [pasar(con, 700), pasar(sin, 700)];
  assert.ok(totalReto(actual(a)) >= 0 && actual(a).hecho === null);
  assert.deepEqual(a.locales, b.locales);
  assert.deepEqual(a.registro, b.registro);
  assert.deepEqual({ ...a.barrio, retos: null }, { ...b.barrio, retos: null });
});

test('simularIntervalo devuelve lo mismo de siempre: los retos no añaden campos', () => {
  const con = simularIntervalo(conReto('clientes'));
  const sin = simularIntervalo({ ...calle({ personas: 3 }) });
  assert.deepEqual(con, sin);
});

test('determinista: de una vez, a trozos y guardando por medio, lo mismo', () => {
  const inicio = () => aPunto([0.9, 0.9, 0.9]);
  const uno = pasar(inicio(), 600);
  let e = inicio();
  for (const paso of [1, 7, 92, 500]) e = JSON.parse(JSON.stringify(pasar(e, paso)));
  assert.deepEqual(e, JSON.parse(JSON.stringify(uno)));
});

// ---------- Quien llega y quien se va ----------

test('quien llega a mitad de semana suma y tiene su parte, pero el objetivo no sube', () => {
  const e = calle({ i: LUNES + SEMANA - 2 * DIA_REAL });
  empezarReto(e, 'clientes', [ANA, BETO], e.intervalo);
  const { objetivo } = actual(e);
  const r = pasar(e, 1);
  const suyo = actual(r).aportes.find((a) => a.local === CRIS);
  assert.equal(suyo.tarde, true);
  assert.equal(actual(r).objetivo, objetivo);
  const entera = calle();
  empezarReto(entera, 'clientes', [CRIS], LUNES);
  assert.ok(Math.abs(suyo.parte / actual(entera).aportes[0].parte - Math.max(PARTE_MINIMA, 2 / 7)) < 0.01);
  assert.deepEqual(actual(r).aportes.map((a) => a.local), [ANA, BETO, CRIS]);
});

test('quien se va deja lo que puso, y lo que le faltaba se quita del objetivo', () => {
  const e = conReto('clientes');
  const a = actual(e);
  a.aportes[1].suma = 100;
  const falta = a.aportes[1].parte - 100;
  const { objetivo } = a;
  assert.equal(convertirEnBot(e, BETO), true);
  assert.deepEqual(actual(e).aportes.map((x) => x.local), [ANA, CRIS]);
  assert.equal(actual(e).otros, 100);
  assert.equal(actual(e).objetivo, objetivoRedondo(objetivo - falta));
  assert.equal(totalReto(actual(e)), 100);
  convertirEnBot(e, CRIS);
  assert.equal(actual(e), null, 'con una sola persona se cancela');
  assert.equal(pasar(e, 5).barrio.retos.actual, null);
});

test('si se va quien tenía el título, la estatua se va con él y el premio de la calle se queda', () => {
  const e = pasar(aPunto(), 1);
  convertirEnBot(e, BETO);
  assert.equal(e.barrio.retos.alma.local, null);
  assert.equal(almaDe(e, e.intervalo), null);
  assert.ok(premioActivo(e, e.intervalo));
  assert.match(textoNovedad(e, e.registro.find((r) => r.tipo === 'reto')), /Bar Beto/);
});

test('los títulos son de la persona: se conservan al traspasar', () => {
  const e = pasar(aPunto(), 1);
  const l = e.locales[BETO];
  reabrir(l, crearLocal(l.nombre, 1), undefined, e.intervalo);
  assert.equal(l.categoria, 1);
  assert.deepEqual(l.retos, { almas: 1 });
});

// ---------- La regla del anfitrión ----------

test('configurarRetos: solo el anfitrión, con un valor válido, y con espera para volver a encender', () => {
  const e = pasar(calle(), 1);
  assert.equal(configurar(e, false, BETO).error, SOLO_ANFITRION);
  assert.equal(configurar(e, false, BOT).error, SOLO_ANFITRION);
  for (const malo of [undefined, null, 'no', 0]) assert.equal(configurar(e, malo).error, 'Esa regla no es válida.', String(malo));
  assert.equal(configurar(e, true).error, 'Los retos ya están encendidos.');
  const apagada = bien(configurar(e, false));
  assert.equal(actual(apagada), null);
  assert.deepEqual(reglaRetos(apagada), { activos: false, cambio: e.intervalo });
  assert.equal(configurar(apagada, false).error, 'Los retos ya están apagados.');
  assert.equal(pasar(apagada, 10).barrio.retos.actual, null, 'apagados, no empieza ninguno');
  assert.match(configurar(apagada, true).error, /espera 30 min/);
  const luego = { ...copia(apagada), intervalo: apagada.intervalo + ESPERA_REGLA };
  const otraVez = pasar(bien(configurar(luego, true)), 1);
  assert.equal(actual(otraVez).id, retoDeSemana(e.semilla, 10), 'el de la semana es el mismo');
  assert.ok(sumas(otraVez).every((s) => s < 50), 'pero empieza de cero');
  // Con el puesto cedido, manda el nuevo anfitrión.
  const cedida = bien(aplicarAccion(e, { tipo: 'cederAnfitrion', objetivo: BETO }, ANA));
  assert.equal(configurar(cedida, false, ANA).error, SOLO_ANFITRION);
  bien(configurar(cedida, false, BETO));
});

test('apagar y encender no da otro premio en la misma semana, y lo ganado se queda', () => {
  const hecho = pasar(aPunto(), 1);
  const apagada = bien(configurar(hecho, false));
  assert.ok(premioActivo(apagada, apagada.intervalo));
  assert.equal(almaDe(apagada, apagada.intervalo).local, BETO);
  apagada.barrio.retos.actual = null; // aunque se hubiera perdido el rastro del reto
  const luego = { ...apagada, intervalo: apagada.intervalo + ESPERA_REGLA };
  assert.equal(actual(pasar(bien(configurar(luego, true)), 5)), null);
});

test('la regla se anota en las novedades de la calle', () => {
  const e = calle();
  anotar(e, ANA, { tipo: 'configurarRetos', activos: false }, e.locales[ANA]);
  anotar(e, ANA, { tipo: 'configurarRetos', activos: true }, e.locales[ANA]);
  assert.deepEqual(e.registro.map((r) => [r.tipo, r.id]), [['regla_retos', 'no'], ['regla_retos', 'si']]);
  assert.deepEqual(e.registro.map((r) => textoNovedad(e, r)), [T.retos.regla.novedadNo('Casa Ana'), T.retos.regla.novedadSi('Casa Ana')]);
});

// ---------- Servidor ----------

test('con el servidor: el navegador predice el mismo reto, y todos ven lo que pone cada uno', async () => {
  const almacen = crearAlmacenMemoria();
  const t0 = msDesdeIntervalo(LUNES);
  const crear = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1 }, t0, 77);
  const { id, codigo } = crear.calle;
  const sync = (u, t, acciones = []) => atender(almacen, u, { op: 'sincronizar', calle: id, acciones }, t);
  assert.equal((await sync('ana', t0 + 600000)).estado.barrio.retos, undefined, 'sola, no hay reto');
  await atender(almacen, 'beto', { op: 'unirse', codigo, nombreLocal: 'Bar Beto' }, t0 + 700000);
  const a = await sync('ana', t0 + 800000);
  const b = await sync('beto', t0 + 1800000);
  assert.equal(actual(a.estado).id, retoDeSemana(77, 10));
  assert.deepEqual(avanzar(a.estado, b.estado.intervalo).estado.barrio.retos, b.estado.barrio.retos);
  const real = almacen.calles.get(id).estado;
  for (const k of real.locales.map((_, n) => n).filter((n) => !real.locales[n].bot)) assert.deepEqual(vistaPara(real, k).barrio.retos, real.barrio.retos);
  const no = await sync('beto', t0 + 1900000, [{ intervalo: b.estado.intervalo, accion: { tipo: 'configurarRetos', activos: false } }]);
  assert.deepEqual(no.rechazadas.map((r) => r.motivo), [SOLO_ANFITRION]);
  const si = await sync('ana', t0 + 2000000, [{ intervalo: b.estado.intervalo, accion: { tipo: 'configurarRetos', activos: false } }]);
  assert.deepEqual(si.rechazadas, []);
  assert.equal(si.estado.barrio.retos.activos, false);
  assert.equal(si.estado.registro.at(-1).tipo, 'regla_retos');
});

test('un servidor sin actualizar no manda retos: la web lo sabe y no enseña los que ella predice', async () => {
  const partida = (estado) => crearPartidaEnLinea({
    calle: { id: 'c1', codigo: 'ABCDEF', indice: 0 },
    llamar: async () => ({ ok: true, estado: copia(estado), noProcesadas: [], rechazadas: [] }),
    almacen: { getItem: () => null, setItem() {} },
  });
  const vieja = partida(calle());
  assert.equal(vieja.info().retosConfirmados, false);
  await vieja.sincronizar();
  assert.equal(vieja.info().retosConfirmados, false);
  const nueva = partida(pasar(calle(), 1));
  await nueva.sincronizar();
  assert.equal(nueva.info().retosConfirmados, true);
  const html = seccionReto(pasar(calle(), 1), { enLinea: true, retosConfirmados: false });
  assert.ok(html.includes(T.retos.esperando));
  assert.doesNotMatch(html, /reto-tarjeta/);
});

// ---------- Interfaz sin DOM ----------

test('la tarjeta: lo común, lo de cada uno y lo que queda; los nombres, escapados', () => {
  const e = conReto('clientes');
  e.locales[BETO].nombre = '<img src=x>';
  actual(e).aportes[1].suma = actual(e).aportes[1].parte / 2;
  const x = estadoReto(e);
  assert.deepEqual(x.reto.filas.map((f) => [f.indice, f.primero, f.tuyo]), [[BETO, true, false], [ANA, false, true], [CRIS, false, false]]);
  assert.ok(x.reto.filas[0].pct >= 49 && x.reto.filas[0].pct <= 50);
  assert.equal(x.reto.quedan, '7 días');
  const html = seccionReto(e, { enLinea: true });
  assert.match(html, /La calle a reventar/);
  assert.match(html, /Acaba en 7 días/);
  assert.equal(html.match(/role="progressbar"/g).length, 4);
  assert.doesNotMatch(html, /<img|undefined|NaN/);
  const sola = crearEstado({ semilla: 1, nombre: 'Sola', ahoraMs: EPOCA_MS, bots: 3 });
  assert.ok(seccionReto(sola, { enLinea: true }).includes(T.retos.sola), 'en una calle con amigos aún sin amigos, se cuenta que existe');
});

test('la tarjeta conseguida, apagada, sin reto y con uno que esta web no conoce', () => {
  const hecho = pasar(aPunto(), 1);
  const html = seccionReto(hecho, { enLinea: true });
  for (const texto of [T.retos.conseguido, T.retos.premioActivo('2 días'), T.retos.alma.es('Bar Beto')]) assert.ok(html.includes(texto), texto);
  assert.ok(seccionReto({ ...hecho, jugador: BETO }).includes(T.retos.alma.eres));
  assert.ok(seccionReto(bien(configurar(pasar(calle(), 1), false))).includes(T.retos.apagados));
  assert.ok(seccionReto(calle()).includes(T.retos.sinReto));
  const raro = conReto('clientes');
  actual(raro).id = 'de_otra_version';
  assert.match(seccionReto(raro), /Reto nuevo/);
  assert.doesNotMatch(seccionReto(raro), /undefined|NaN/);
});

test('«Reglas de la calle»: el interruptor de los retos, solo para el anfitrión y con su espera', () => {
  const ver = (e, opciones = {}) => seccionRegla(e, { enLinea: true, ...opciones });
  const boton = /<button[^>]*data-accion="reglaRetos"[^>]*>/;
  assert.match(ver(calle()).match(boton)[0], /aria-checked="true"[\s\S]*data-valor="no"/);
  assert.doesNotMatch(ver(calle({ jugador: BETO })), boton);
  const apagada = bien(configurar(calle(), false));
  assert.match(ver(apagada).match(boton)[0], /disabled/);
  assert.match(ver(apagada), /encenderlos dentro de 30 min/);
  assert.doesNotMatch(ver(calle(), { sinReglaRetos: true }), boton);
  assert.ok(ver(calle(), { sinReglaRetos: true }).includes(T.retos.regla.servidorAntiguo));
});

test('avisos: uno al empezar, uno al conseguirlo y uno si no se llega, con claves que no cambian', () => {
  const claves = (e) => avisosDeRetos(e).map((a) => a.clave);
  const e = pasar(calle(), 1);
  assert.deepEqual(claves(e), ['reto-nuevo:10']);
  assert.deepEqual(claves(pasar(e, 100)), ['reto-nuevo:10']);
  const hecho = pasar(aPunto(), 1);
  assert.deepEqual(claves(hecho), ['reto-si:10']);
  assert.match(avisosDeRetos(hecho)[0].texto, /Bar Beto es el Alma de la calle/);
  assert.match(avisosDeRetos({ ...hecho, jugador: BETO })[0].texto, /tú eres el Alma/);
  const perdido = conReto('clientes');
  perdido.intervalo = finDeSemana(10);
  asegurarReto(perdido, perdido.intervalo);
  assert.deepEqual(claves(perdido), ['reto-no:10', 'reto-nuevo:11']);
  for (const a of [e, hecho, perdido].flatMap(avisosDeRetos)) assert.doesNotMatch(a.texto, /undefined|NaN/);
});

test('etiqueta del título, novedad y lo que se ve en 3D', () => {
  const e = pasar(aPunto(), 1);
  assert.equal(etiquetaAlma(e, ANA), null);
  assert.equal(etiquetaAlma(e, BETO).texto, T.retos.alma.etiqueta);
  assert.equal(textoNovedad(e, { tipo: 'reto', id: 'clientes', local: BETO }), T.retos.novedad('La calle a reventar', 'Bar Beto'));
  assert.deepEqual(visualRetos(e), { fiesta: true, alma: { indice: BETO, nombre: 'Bar Beto' } });
  assert.deepEqual(visualRetos(calle()), { fiesta: false, alma: null });
  assert.equal(retoActual(calle(), LUNES), null);
});

test('plazoReal: días y horas, y minutos al final', () => {
  const h = DIA_REAL / 24;
  assert.deepEqual([SEMANA, DIA_REAL + 1, DIA_REAL, 5 * h, h, h / 2].map(plazoReal), ['7 días', '1 día y 1 h', '1 día', '5 h', '1 h', '30 min']);
});

// ---------- Calle en 3D ----------

test('3D: la estatua sale delante de su local, cambia con el título y se libera; las guirnaldas, con el premio', async () => {
  const contexto = new Proxy({}, { get: (_, k) => (k === 'measureText' ? (x) => ({ width: String(x).length * 20 }) : () => {}), set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => contexto }) };
  const { crearCapaRetos } = await import('../js/ui/calle3d/capaRetos.js');
  const { crearAmbienteEvento } = await import('../js/ui/calle3d/ambienteEvento.js');
  const escena = new THREE.Scene();
  const capa = crearCapaRetos(escena);
  const edificios = [{ indice: 0, x0: 0, ancho: 6 }, { indice: 1, x0: 6, ancho: 5 }];
  const alma = (indice, nombre) => ({ fiesta: true, alma: { indice, nombre } });
  capa.actualizar(edificios, { fiesta: false, alma: null }, 0, 0.016);
  assert.deepEqual([capa.info().estatua, escena.children.length], [null, 0]);
  capa.actualizar(edificios, alma(1, 'Bar Beto'), 1, 0.016);
  const estatua = escena.getObjectByName('estatua-alma');
  assert.ok(estatua.position.x > 6 && estatua.position.x < 11 && estatua.position.z < 2.6);
  for (let k = 0; k < 60; k++) capa.actualizar(edificios, alma(1, 'Bar Beto'), 1 + k / 60, 0.016);
  assert.equal(estatua.scale.x, 1);
  assert.equal(escena.children.length, 1, 'no se repite en cada fotograma');
  capa.actualizar(edificios, alma(0, 'Casa Ana'), 3, 0.016);
  assert.deepEqual([capa.info().estatua, escena.children.length], [0, 1]);
  capa.actualizar(edificios, alma(7, 'Nadie'), 3, 0.016);
  assert.equal(escena.children.length, 0, 'un local que no está no tiene estatua');
  capa.actualizar(edificios, undefined, 3, 0.016);
  capa.dispose();

  const otra = new THREE.Scene();
  otra.background = new THREE.Color('#ffffff');
  otra.fog = new THREE.Fog('#ffffff', 1, 2);
  const ambiente = crearAmbienteEvento(otra);
  ambiente.actualizar(null, 0.016, 0, { fiesta: true });
  assert.ok(ambiente.info().guirnaldas > 0);
  ambiente.actualizar(null, 0.016, 0, { fiesta: false });
  assert.equal(ambiente.info().guirnaldas, 0);
  ambiente.actualizar('fiesta', 0.016, 0, { fiesta: true });
  assert.ok(ambiente.info().guirnaldas > 0);
});

// ---------- Modo desarrollador ----------

test('modo desarrollador: cada situación de cada reto, con una vecina de prueba si hace falta', () => {
  const sola = pasar(crearEstado({ semilla: 5, nombre: 'Ana', ahoraMs: msDesdeIntervalo(LUNES + 500), bots: 2 }), 5);
  const antes = copia(sola);
  for (const id of IDS_RETOS) {
    for (const s of SITUACIONES_RETO) {
      const e = pasar(forzarReto(sola, id, s), 1);
      const { retos } = e.barrio;
      assert.equal(e.locales.length, 4, 'la vecina, al final');
      if (s === 'cumplido') assert.ok(retos.ultimo.hecho && retos.premio && retos.alma, id);
      else if (s === 'fallido') assert.deepEqual([retos.ultimo.id, retos.ultimo.hecho, retos.premio], [id, false, null]);
      else assert.equal(retos.actual.id, id);
      if (s === 'casi') assert.ok(estadoReto(e).reto.pct >= 90, `${id}: ${estadoReto(e).reto.pct}`);
    }
  }
  assert.deepEqual(sola, antes, 'no toca la partida que recibe');
  const con = forzarReto(sola, 'clientes', 'cumplido');
  const limpia = quitarRetos(con);
  assert.deepEqual([limpia.locales.length, limpia.barrio.retos], [3, undefined]);
  assert.doesNotThrow(() => pasar(fijarLocales(con, 2), 5), 'quitar locales no deja aportaciones de quien no está');
  assert.equal(forzarReto(fijarLocales(sola, 8), 'clientes', 'casi').locales.length, 8);
  assert.throws(() => forzarReto(sola, 'constructor', 'casi'));
});
