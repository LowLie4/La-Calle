// Eventos de calle (js/sim/eventos.js, js/sim/datos/eventos.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { aplicarEnLocal } from '../js/sim/acciones.js';
import { analizarPlano, autocolocar } from '../js/sim/plano.js';
import {
  eventoDelDia, estadoEvento, efectosDelDia, factorAtraccion, analisisConEvento, ajusteSanidad, holguraFregado, factorDemanda,
} from '../js/sim/eventos.js';
import { EVENTOS, IDS_EVENTOS, PROB_EVENTO } from '../js/sim/datos/eventos.js';
import { limitesCapacidad } from '../js/sim/local.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, diaDeIntervalo, MS_POR_INTERVALO } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { tarjetaEvento, eventosAusencia, textoInicioDia } from '../js/ui/textosEventos.js';
import { textoResena } from '../js/ui/textosResenas.js';

const DIA = 50; // un día cualquiera
const inicioDia = (dia) => EPOCA_MS + dia * INTERVALOS_POR_DIA * MS_POR_INTERVALO;

/** Calle al empezar el día DIA con el evento `id` impuesto (null: día normal). */
function calleCon(id, { semilla = 7, bots = 5, preparar = null } = {}) {
  const e = crearEstado({ semilla, nombre: 'Prueba', ahoraMs: inicioDia(DIA), bots });
  e.locales.forEach((l) => { l.dinero = 1e7; });
  if (preparar) preparar(e);
  e.barrio.evento = { dia: DIA, id, proximo: null };
  return e;
}

/** Simula `intervalos` desde el principio del día y devuelve el estado final. */
function jugar(e, intervalos = INTERVALOS_POR_DIA - 1) {
  return avanzar(e, e.intervalo + intervalos).estado;
}

test('catálogo: al menos 7 eventos con icono, nombre, descripción y consejo; los pesos suman 100', () => {
  assert.ok(IDS_EVENTOS.length >= 7);
  let peso = 0;
  for (const id of IDS_EVENTOS) {
    const e = EVENTOS[id];
    assert.equal(e.id, id);
    for (const campo of ['icono', 'nombre', 'descripcion', 'consejo']) assert.ok(typeof e[campo] === 'string' && e[campo].length > 0, `${id}.${campo}`);
    peso += e.peso;
  }
  assert.equal(peso, 100);
  // Los ids se guardan: no se renombran.
  assert.deepEqual(IDS_EVENTOS, ['futbol', 'lluvia', 'fiesta', 'sanidad', 'calor', 'turistas', 'mercado', 'critico']);
});

test('determinismo: el evento de un día solo depende de la semilla de la calle y del día', () => {
  for (let d = 0; d < 200; d++) assert.equal(eventoDelDia(123, d), eventoDelDia(123, d));
  const a = Array.from({ length: 200 }, (_, d) => eventoDelDia(1, d));
  const b = Array.from({ length: 200 }, (_, d) => eventoDelDia(2, d));
  assert.notDeepEqual(a, b, 'otra calle, otros eventos');
  const e = crearEstado({ semilla: 99, nombre: 'X', ahoraMs: inicioDia(DIA) + 1e6 });
  assert.deepEqual(e.barrio.evento, estadoEvento(99, DIA));
});

test('unos 60 % de los días hay evento, y salen todos los del catálogo según su peso', () => {
  const n = 20000;
  const cuenta = {};
  for (let d = 0; d < n; d++) { const id = eventoDelDia(4242, d); cuenta[id] = (cuenta[id] ?? 0) + 1; }
  const conEvento = n - (cuenta.null ?? 0);
  assert.ok(Math.abs((100 * conEvento) / n - PROB_EVENTO) < 2, `${(100 * conEvento) / n} %`);
  for (const id of IDS_EVENTOS) {
    const esperado = (conEvento * EVENTOS[id].peso) / 100;
    assert.ok(Math.abs(cuenta[id] - esperado) < esperado * 0.15, `${id}: ${cuenta[id]} frente a ${esperado}`);
  }
});

test('la víspera anuncia el evento que de verdad llega al día siguiente', () => {
  let e = crearEstado({ semilla: 31, nombre: 'X', ahoraMs: inicioDia(DIA), bots: 2 });
  for (let k = 0; k < 6; k++) {
    const proximo = e.barrio.evento.proximo;
    const dia = e.barrio.evento.dia;
    e = avanzar(e, (dia + 1) * INTERVALOS_POR_DIA + 1).estado; // primer intervalo del día siguiente
    assert.equal(e.barrio.evento.dia, dia + 1);
    assert.equal(e.barrio.evento.id, proximo);
  }
});

test('todos los locales de la calle (también los bots) viven el mismo evento: el día de mercado todos gastan menos', () => {
  const normal = jugar(calleCon(null), 100);
  const mercado = jugar(calleCon('mercado'), 100);
  assert.equal(mercado.barrio.evento.id, 'mercado');
  mercado.locales.forEach((l, k) => {
    assert.ok(Math.abs(l.stats.hoy.clientes - normal.locales[k].stats.hoy.clientes) < 1e-9, 'mismos clientes');
    assert.ok(l.stats.hoy.gastos < normal.locales[k].stats.hoy.gastos, `${l.nombre} (${l.bot ? 'bot' : 'persona'}) paga menos ingredientes`);
    assert.ok(l.dinero > normal.locales[k].dinero);
  });
  assert.ok(mercado.locales.filter((l) => l.bot).length === 5);
});

test('un día normal no cambia nada: los efectos neutros dejan la simulación como antes', () => {
  const ev = efectosDelDia(null);
  assert.equal(ev.id, null);
  const e = crearEstado({ semilla: 3, nombre: 'X', ahoraMs: inicioDia(DIA) });
  const a = analizarPlano(e.locales[0]);
  assert.equal(analisisConEvento(ev, a), a);
  assert.equal(factorAtraccion(ev, e.locales[0], a), 1);
  assert.equal(factorDemanda(ev, 'comida', 'turista'), 1);
});

/** Compra y coloca (donde quepa) `n` objetos de un tipo en el local del jugador. */
function poner(e, tipo, n) {
  const l = e.locales[0];
  for (let k = 0; k < n; k++) {
    const posicion = autocolocar(l, tipo);
    assert.ok(posicion, `cabe ${tipo}`);
    assert.equal(aplicarEnLocal(l, { tipo: 'comprarObjeto', objeto: tipo, posicion }), null);
  }
}

/** Pone dos tramos de barra al jugador. */
function conBarra(e) {
  e.locales[0].niveles.ampliacion = 2;
  poner(e, 'barra', 2);
}

test('partido de fútbol: más gente por la noche, y más aún en los locales con barra', () => {
  const desdeCena = (e) => avanzar(e, e.intervalo + 20 * 12 + 6).estado; // hasta las 20:30
  const cena = 12 * 3; // tres horas de cena
  const base = desdeCena(calleCon(null, { preparar: conBarra }));
  const futbol = desdeCena(calleCon(null, { preparar: conBarra }));
  futbol.barrio.evento.id = 'futbol';
  const sinB = jugar(base, cena);
  const conF = jugar(futbol, cena);
  const total = (e) => e.locales.reduce((a, l) => a + l.stats.hoy.clientes, 0);
  assert.ok(total(conF) > total(sinB), 'más clientes en la calle');
  const a = analizarPlano(base.locales[0]);
  assert.ok(a.plazasBarra >= 6);
  assert.ok(factorAtraccion(efectosDelDia('futbol'), base.locales[0], a) > factorAtraccion(efectosDelDia('futbol'), base.locales[1], analizarPlano(base.locales[1])));
});

test('lluvia: la terraza solo cuenta al 40 % y un local con terraza atiende a menos gente', () => {
  const terraza = (e) => {
    e.locales[0].niveles.terraza = 2;
    poner(e, 'mesa_terraza', 3);
  };
  const e = calleCon(null, { preparar: terraza });
  const a = analizarPlano(e.locales[0]);
  assert.ok(a.plazasTerraza >= 12);
  const conLluvia = analisisConEvento(efectosDelDia('lluvia'), a);
  assert.ok(Math.abs(conLluvia.plazas - (a.plazas - 0.6 * a.plazasTerraza)) < 1e-9);
  assert.ok(factorAtraccion(efectosDelDia('lluvia'), e.locales[0], a) < 1, 'con terraza atrae menos');
  assert.ok(factorAtraccion(efectosDelDia('lluvia'), e.locales[1], analizarPlano(e.locales[1])) > 1, 'sin terraza, algo más (se come dentro)');
  const seco = jugar(calleCon(null, { preparar: terraza }));
  const mojado = jugar(calleCon('lluvia', { preparar: terraza }));
  assert.ok(mojado.locales[0].stats.hoy.clientes < seco.locales[0].stats.hoy.clientes);
});

test('fiesta del barrio: más gente en la calle, pero la espera pesa más (más se marchan)', () => {
  const normal = jugar(calleCon(null));
  const fiesta = jugar(calleCon('fiesta'));
  const suma = (e, k) => e.locales.reduce((a, l) => a + l.stats.hoy[k], 0);
  assert.ok(suma(fiesta, 'clientes') > suma(normal, 'clientes'));
  assert.ok(suma(fiesta, 'perdidos') > suma(normal, 'perdidos'));
  const p = efectosDelDia('fiesta').perfiles;
  assert.ok(p.oficinista.pesos.rapidez > EVENTOS.fiesta.efectos.rapidez * 3 - 1e-9);
  assert.ok(p.estudiante.abandono > 0.25);
});

test('inspección de sanidad: el fregado con holgura sube la valoración y al límite la baja', () => {
  const ev = efectosDelDia('sanidad');
  assert.ok(ajusteSanidad(ev, 2) > 0);
  assert.equal(ajusteSanidad(ev, 1.1), 0);
  assert.ok(ajusteSanidad(ev, 0.5) < 0);
  assert.ok(ajusteSanidad(ev, 0.5) < ajusteSanidad(ev, 1));
  assert.equal(ajusteSanidad(efectosDelDia(null), 0.5), 0);
  // Un local con muchas mesas, fuegos y personal pero un solo fregadero (fregado al límite) pierde fama; uno con
  // fregado de sobra la gana.
  const sinFregado = (e) => {
    const l = e.locales[0];
    l.niveles.ampliacion = 2;
    l.niveles.cocinero = 1;
    l.niveles.camarero = 2;
    poner(e, 'mesa_4', 3);
    poner(e, 'fogon', 3);
  };
  const lim = (e) => holguraFregado(limitesCapacidad(e.locales[0], 8, analizarPlano(e.locales[0])));
  const malo = calleCon(null, { preparar: sinFregado });
  assert.ok(lim(malo) < 1, `holgura ${lim(malo)}`);
  const famaMala = (id) => { const e = calleCon(id, { preparar: sinFregado }); return jugar(e).locales[0].fama; };
  assert.ok(famaMala('sanidad') < famaMala(null));
  const sobrado = (e) => { e.locales[0].niveles.friegaplatos = 1; };
  const bueno = calleCon(null, { preparar: sobrado });
  assert.ok(lim(bueno) >= EVENTOS.sanidad.efectos.sanidad.holgura, `holgura ${lim(bueno)}`);
  const famaBuena = (id) => jugar(calleCon(id, { preparar: sobrado })).locales[0].fama;
  assert.ok(famaBuena('sanidad') > famaBuena(null));
});

test('ola de calor: sin cámara frigorífica se atrae menos; más ganas de postres y platos ligeros', () => {
  const ev = efectosDelDia('calor');
  const e = calleCon(null);
  const a = analizarPlano(e.locales[0]);
  assert.equal(a.camaras, 0);
  assert.ok(factorAtraccion(ev, e.locales[0], a) < 1);
  assert.ok(factorAtraccion(ev, e.locales[0], { ...a, camaras: 1 }) > 1);
  assert.ok(ev.perfiles.familia.gustos.postre > EVENTOS.calor.efectos.gustos.postre);
  assert.ok(factorDemanda(ev, 'comida', 'oficinista') < 1 && factorDemanda(ev, 'merienda', 'familia') > 1);
  // Con cámara se aguanta mejor el calor que sin ella (el mismo local, con y sin una cámara).
  const camara = (x) => poner(x, 'camara', 1);
  const cambio = (preparar) => jugar(calleCon('calor', { preparar, bots: 0 })).locales[0].stats.hoy.clientes
    / jugar(calleCon(null, { preparar, bots: 0 })).locales[0].stats.hoy.clientes;
  assert.ok(cambio(camara) > cambio(null), `con cámara ${cambio(camara)}, sin cámara ${cambio(null)}`);
});

test('turistas: más turistas en la calle, con más presupuesto; crítico: más gourmets y premio a la fama alta', () => {
  assert.ok(factorDemanda(efectosDelDia('turistas'), 'cena', 'turista') > 1);
  assert.equal(factorDemanda(efectosDelDia('turistas'), 'cena', 'estudiante'), 1);
  assert.ok(efectosDelDia('turistas').perfiles.turista.presupuesto > 2500);
  const normal = jugar(calleCon(null));
  const turistas = jugar(calleCon('turistas'));
  const suma = (e) => e.locales.reduce((a, l) => a + l.stats.hoy.clientes, 0);
  assert.ok(suma(turistas) > suma(normal));
  const ev = efectosDelDia('critico');
  assert.ok(factorDemanda(ev, 'cena', 'gourmet') > 1);
  const e = calleCon(null);
  const a = analizarPlano(e.locales[0]);
  e.locales[0].fama = 4.5;
  assert.ok(factorAtraccion(ev, e.locales[0], a) > 1);
  e.locales[0].fama = 3;
  assert.equal(factorAtraccion(ev, e.locales[0], a), 1);
});

test('migración v7 → v8: el barrio recibe el evento del día (el mismo que daría la simulación) y nada más cambia', () => {
  const e = crearEstado({ semilla: 77, nombre: 'Casa Vieja', ahoraMs: inicioDia(DIA) + 5e6, bots: 5 });
  const v7 = structuredClone(e);
  v7.version = 7;
  delete v7.barrio.evento;
  const m = migrarEstado(7, structuredClone(v7));
  assert.ok(VERSION_ESTADO >= 8); // las migraciones siguientes (v9: minijuegos) no tocan el evento
  assert.equal(m.version, VERSION_ESTADO);
  assert.deepEqual(m.barrio.evento, estadoEvento(77, diaDeIntervalo(e.intervalo)));
  const { evento, ...barrio } = m.barrio;
  assert.ok(evento);
  assert.deepEqual({ ...m, version: 7, barrio }, v7);
  // Desde muy atrás (v1 no tiene barrio con evento) también llega.
  const { estado } = avanzar(m, m.intervalo + INTERVALOS_POR_DIA);
  assert.equal(estado.barrio.evento.dia, diaDeIntervalo(estado.intervalo - 1));
});

test('el servidor y el navegador sacan el mismo evento (y el mismo anuncio para mañana)', async () => {
  const almacen = crearAlmacenMemoria();
  const t0 = inicioDia(400) + 13 * 3600 * 1000;
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana' }, t0, 1234);
  const dia0 = diaDeIntervalo(r.estado.intervalo);
  assert.deepEqual(r.estado.barrio.evento, estadoEvento(1234, dia0));
  // Dos días después (sincronizando), el servidor ha rotado el evento igual que lo haría el navegador.
  const t1 = t0 + 2 * INTERVALOS_POR_DIA * MS_POR_INTERVALO;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: r.calle.id, acciones: [] }, t1);
  const local = avanzar(r.estado, s.estado.intervalo).estado;
  assert.deepEqual(s.estado.barrio.evento, local.barrio.evento);
  assert.deepEqual(s.estado.barrio.evento, estadoEvento(1234, diaDeIntervalo(s.estado.intervalo - 1)));
  // El estado (con el evento) cruza a JSON (jsonb) sin perder nada.
  assert.deepEqual(JSON.parse(JSON.stringify(s.estado)).barrio, s.estado.barrio);
});

test('«Mientras no estabas»: el resumen lleva los eventos de cada día y cómo te fue', () => {
  const e = crearEstado({ semilla: 5, nombre: 'X', ahoraMs: inicioDia(DIA), bots: 2 });
  const { estado, resumen } = avanzar(e, e.intervalo + 3 * INTERVALOS_POR_DIA + 100);
  assert.equal(resumen.eventos.length, 4);
  resumen.eventos.forEach((d, k) => {
    assert.equal(d.dia, DIA + k);
    assert.equal(d.id, eventoDelDia(5, DIA + k));
    assert.ok(d.clientes > 0);
  });
  const textos = eventosAusencia(resumen, estado);
  assert.equal(textos.length, resumen.eventos.filter((d) => d.id).length);
  for (const t of textos) assert.match(t, /clientes/);
});

test('interfaz: tarjeta del evento, registro y reseñas que lo mencionan', () => {
  const e = calleCon('lluvia');
  e.barrio.evento.proximo = 'futbol';
  const t = tarjetaEvento(e);
  assert.equal(t.nombre, 'Lluvia');
  assert.match(t.manana, /Partido de fútbol/);
  assert.ok(t.efecto);
  assert.match(textoInicioDia(e), /Hoy en la calle: 🌧️ Lluvia.*Mañana: ⚽ Partido de fútbol/);
  e.barrio.evento = { dia: DIA, id: null, proximo: null };
  assert.equal(tarjetaEvento(e).nombre, 'Día normal');
  const r = { intervalo: 1, estrellas: 4, causa: 'todoBien', frase: 3, autor: 3, evento: 'lluvia' };
  assert.match(textoResena(r), /lluvia|chaparrón/);
  assert.doesNotMatch(textoResena({ ...r, evento: undefined }), /lluvia|chaparrón/);
});

test('las reseñas de un día con evento guardan su id', () => {
  const e = jugar(calleCon('fiesta', { bots: 0 }));
  const resenas = e.locales[0].opiniones.resenas;
  assert.ok(resenas.length > 0);
  assert.ok(resenas.every((r) => r.evento === 'fiesta'));
  const n = jugar(calleCon(null, { bots: 0 }));
  assert.ok(n.locales[0].opiniones.resenas.every((r) => r.evento === undefined));
});
