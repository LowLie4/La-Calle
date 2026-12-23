// El anfitrión de la calle y ceder el puesto (js/sim/anfitrion.js, servidor/sync.js y docs/sabotaje.md, sección 17).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearEstado, avanzar, statsIniciales, VERSION_ESTADO } from '../js/sim/estado.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { crearLocal } from '../js/sim/local.js';
import { aplicarAccion, aplicarEnLocal } from '../js/sim/acciones.js';
import { prestigioInicial } from '../js/sim/datos/prestigio.js';
import { ESPERA_REGLA } from '../js/sim/datos/sabotajes.js';
import { sabotajesVacios } from '../js/sim/sabotajes.js';
import {
  ESPERA_CESION, anfitrionDe, candidatosAnfitrion, cesionDe, esperaCesion, motivoNoCeder,
} from '../js/sim/anfitrion.js';
import { atender, crearAlmacenMemoria, procesar, vistaPara } from '../servidor/sync.js';
import { crearPartidaEnLinea, AVISO_SERVIDOR_ANTIGUO } from '../js/red/enLinea.js';
import { vecinoDePrueba, irALocal } from '../js/dev/herramientas.js';
import { EPOCA_MS, MS_POR_INTERVALO, intervaloDesdeMs } from '../js/sim/tiempo.js';
import { textoNovedad, seccionRegla } from '../js/ui/paneles.js';
import { estadoRegla } from '../js/ui/textosSabotajes.js';
import { avisosDeAnfitrion, estadoAnfitrion } from '../js/ui/textosAnfitrion.js';
import { T } from '../js/textos.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000; // medianoche de un día de juego
const copia = (x) => structuredClone(x);
const [ANA, BETO, CRIS, BOT] = [0, 1, 2, 3];
const NO_PUEDE_CEDER = 'Solo el anfitrión puede ceder el puesto.';
const NO_PUEDE_CONFIGURAR = 'Solo el anfitrión puede cambiar las reglas de la calle.';

/** Calle con tres personas y un vecino automático detrás, vista por `jugador`. */
function calle({ sabotajes = true, jugador = ANA } = {}) {
  const e = crearEstado({ semilla: 7, nombre: 'Casa Ana', ahoraMs: T0, bots: 1, sabotajes });
  ['Bar Beto', 'Mesón Cris'].forEach((nombre, n) => {
    const l = crearLocal(nombre);
    l.prestigio = prestigioInicial();
    l.stats = statsIniciales(e.intervalo);
    l.sabotajes = sabotajesVacios();
    l.defensas = {};
    e.locales.splice(1 + n, 0, l);
  });
  e.jugador = jugador;
  return e;
}
const bien = (r) => { assert.equal(r.ok, true, r.error); return r.estado; };
const saltar = (e, n) => ({ ...copia(e), intervalo: e.intervalo + n }); // mueve el reloj sin simular
const ceder = (e, de, objetivo) => aplicarAccion(e, { tipo: 'cederAnfitrion', objetivo }, de);
const configurar = (e, de, sabotajes) => aplicarAccion(e, { tipo: 'configurarCalle', sabotajes }, de);

// ---------- Quién es ----------

test('anfitrionDe: sin campo, el local 0; con uno que no vale, también', () => {
  const e = calle();
  assert.equal(Object.hasOwn(e.barrio, 'anfitrion'), false, 'una calle nueva no lleva el campo');
  assert.equal(anfitrionDe(e), ANA);
  assert.equal(cesionDe(e), null);
  e.barrio.anfitrion = CRIS;
  assert.equal(anfitrionDe(e), CRIS);
  for (const malo of [BOT, 9, -1, 1.5, '1', null, undefined, NaN, {}]) {
    e.barrio.anfitrion = malo;
    assert.equal(anfitrionDe(e), ANA, String(malo));
  }
  assert.equal(anfitrionDe(undefined), 0);
  assert.equal(anfitrionDe({ locales: [] }), 0);
});

test('los candidatos son las demás personas, nunca un vecino automático', () => {
  const e = calle();
  assert.deepEqual(candidatosAnfitrion(e), [BETO, CRIS]);
  e.barrio.anfitrion = BETO;
  assert.deepEqual(candidatosAnfitrion(e), [ANA, CRIS]);
  assert.deepEqual(candidatosAnfitrion(crearEstado({ semilla: 1, nombre: 'Sola', ahoraMs: T0, bots: 3 })), []);
});

// ---------- La acción ----------

test('cederAnfitrion: rechaza a quien no lo es, a uno mismo, a un vecino automático y lo que no existe', () => {
  const e = calle();
  const antes = copia(e);
  assert.equal(ceder(e, BETO, CRIS).error, NO_PUEDE_CEDER);
  assert.equal(ceder(e, BETO, BETO).error, NO_PUEDE_CEDER, 'nadie se lo queda por su cuenta');
  assert.equal(ceder(e, BOT, ANA).error, NO_PUEDE_CEDER);
  assert.equal(ceder(e, ANA, ANA).error, 'Ya eres el anfitrión.');
  assert.equal(ceder(e, ANA, BOT).error, 'Los vecinos automáticos no pueden ser anfitriones.');
  for (const malo of [9, -1, 1.5, '1', null, undefined, '__proto__']) assert.equal(ceder(e, ANA, malo).error, 'Ese local no existe.', String(malo));
  assert.equal(aplicarEnLocal(e.locales[ANA], { tipo: 'cederAnfitrion', objetivo: BETO }), 'Ahora no se puede ceder el anfitrión.', 'sin la calle entera');
  assert.deepEqual(e, antes);
});

test('ceder: cambia el puesto y nada más, y desde entonces solo el nuevo cambia las reglas', () => {
  const e = calle();
  const r = bien(ceder(e, ANA, CRIS));
  assert.equal(anfitrionDe(r), CRIS);
  assert.deepEqual(cesionDe(r), { de: ANA, a: CRIS, intervalo: e.intervalo });
  assert.deepEqual(r.locales, e.locales, 'es gratis y no toca ningún local');
  assert.deepEqual(r.barrio.sabotaje, e.barrio.sabotaje, 'la regla se conserva');
  assert.equal(r.version, VERSION_ESTADO);
  assert.equal(configurar(r, ANA, false).error, NO_PUEDE_CONFIGURAR);
  assert.equal(configurar(r, BETO, false).error, NO_PUEDE_CONFIGURAR);
  assert.equal(bien(configurar(r, CRIS, false)).barrio.sabotaje.activo, false);
  assert.equal(ceder(saltar(r, ESPERA_CESION), ANA, BETO).error, NO_PUEDE_CEDER);
});

test('la espera de la regla no se salta cediendo el puesto', () => {
  const apagada = bien(configurar(calle(), ANA, false));
  const r = bien(ceder(apagada, ANA, BETO));
  assert.match(configurar(r, BETO, true).error, /^Acabas de apagarlos: espera 30 min\.$/);
  assert.equal(bien(configurar(saltar(r, ESPERA_REGLA), BETO, true)).barrio.sabotaje.activo, true);
});

test('hay que esperar 10 minutos reales entre dos cesiones, las haga quien las haga', () => {
  assert.equal(ESPERA_CESION * MS_POR_INTERVALO, 10 * 60000);
  const r = bien(ceder(calle(), ANA, BETO));
  assert.equal(ceder(r, BETO, ANA).error, 'El anfitrión acaba de cambiar: espera 10 min.');
  assert.equal(ceder(saltar(r, ESPERA_CESION - 1), BETO, CRIS).error, 'El anfitrión acaba de cambiar: espera 1 min.');
  assert.equal(esperaCesion(r, r.intervalo + ESPERA_CESION - 1), 1);
  const vuelta = bien(ceder(saltar(r, ESPERA_CESION), BETO, ANA));
  assert.equal(anfitrionDe(vuelta), ANA);
  assert.equal(bien(configurar(vuelta, ANA, false)).barrio.sabotaje.activo, false);
  assert.equal(motivoNoCeder(calle(), ANA, BETO, 0), null, 'la primera vez no hay espera');
});

test('el puesto es de la persona: se conserva al simular, al migrar y al cambiar de local', () => {
  const r = bien(ceder(calle(), ANA, BETO));
  assert.equal(anfitrionDe(avanzar(r, r.intervalo + 300).estado), BETO);
  assert.equal(anfitrionDe(migrarEstado(12, { ...copia(r), version: 12 })), BETO);
  assert.equal(anfitrionDe(migrarEstado(13, { ...copia(r), version: 13 })), BETO);
  const otro = irALocal({ ...copia(r), jugador: BETO }, { linea: 'restaurante', categoria: 1 });
  assert.equal(anfitrionDe(otro), BETO);
});

test('quién sea el anfitrión no cambia nada de la simulación', () => {
  const e = calle();
  const sin = avanzar(e, e.intervalo + 600).estado;
  const con = avanzar(bien(ceder(e, ANA, CRIS)), e.intervalo + 600).estado;
  assert.deepEqual(con.locales, sin.locales);
  const { anfitrion, cesion, ...barrio } = con.barrio;
  assert.deepEqual(barrio, sin.barrio);
});

// ---------- Servidor ----------

test('el servidor rehace las cesiones con el mismo resultado que el navegador', () => {
  let real = calle();
  const pasos = [
    [BETO, { tipo: 'cederAnfitrion', objetivo: BETO }], // rechazada: no lo es
    [ANA, { tipo: 'cederAnfitrion', objetivo: BOT }], // rechazada: vecino automático
    [ANA, { tipo: 'cederAnfitrion', objetivo: BETO }],
    [ANA, { tipo: 'configurarCalle', sabotajes: false }], // rechazada: ya no lo es
    [BETO, { tipo: 'configurarCalle', sabotajes: false }],
    [BETO, { tipo: 'cederAnfitrion', objetivo: CRIS }], // rechazada: la espera
  ];
  const rechazos = [];
  for (const [quien, accion] of pasos) {
    const cuando = real.intervalo + 1;
    const prediccion = aplicarAccion(avanzar(copia(vistaPara(real, quien)), cuando).estado, accion);
    const r = procesar(copia(real), quien, [{ n: 0, intervalo: cuando, accion }], cuando);
    real = r.estado;
    const motivo = r.rechazadas[0]?.motivo ?? null;
    assert.equal(prediccion.ok ? null : prediccion.error, motivo, accion.tipo);
    if (motivo) rechazos.push(motivo);
    else assert.deepEqual(prediccion.estado.barrio, vistaPara(real, quien).barrio);
  }
  assert.deepEqual(rechazos, [
    NO_PUEDE_CEDER, 'Los vecinos automáticos no pueden ser anfitriones.', NO_PUEDE_CONFIGURAR, 'El anfitrión acaba de cambiar: espera 10 min.',
  ]);
  assert.deepEqual(real.registro.filter((x) => x.tipo === 'anfitrion' || x.tipo === 'regla_sabotajes').map(({ tipo, local, con, id }) => [tipo, local, con, id]), [
    ['anfitrion', ANA, BETO, undefined], ['regla_sabotajes', BETO, undefined, 'no'],
  ]);
});

test('una calle por el servidor: quien se une recibe el puesto y manda; el estado guardado lo dice', async () => {
  const almacen = crearAlmacenMemoria();
  const crear = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 2, sabotajes: true }, T0, 5);
  const unir = await atender(almacen, 'beto', { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
  const beto = unir.estado.jugador;
  let t = T0;
  const mandar = (u, accion) => {
    t += 60000;
    return atender(almacen, u, { op: 'sincronizar', calle: crear.calle.id, acciones: [{ intervalo: intervaloDesdeMs(t), accion }] }, t);
  };
  const motivos = (r) => r.rechazadas.map((x) => x.motivo);
  assert.deepEqual(motivos(await mandar('beto', { tipo: 'configurarCalle', sabotajes: false })), [NO_PUEDE_CONFIGURAR]);
  assert.deepEqual(motivos(await mandar('ana', { tipo: 'cederAnfitrion', objetivo: beto })), []);
  assert.deepEqual(motivos(await mandar('ana', { tipo: 'configurarCalle', sabotajes: false })), [NO_PUEDE_CONFIGURAR]);
  const r = await mandar('beto', { tipo: 'configurarCalle', sabotajes: false });
  assert.deepEqual(motivos(r), []);
  assert.equal(anfitrionDe(r.estado), beto);
  const guardado = almacen.calles.get(crear.calle.id);
  assert.equal(guardado.estado.barrio.anfitrion, beto);
  assert.equal(guardado.creadaPor, 'ana', 'creada_por no cambia: no pinta nada');
  assert.equal(guardado.miembros.get('ana'), 0, 'ni nadie cambia de sitio');
});

test('fijarlo a mano en la base de datos (docs/supabase.md) vale: el servidor lo respeta y sube la versión', async () => {
  const almacen = crearAlmacenMemoria();
  const crear = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 0, sabotajes: true }, T0, 5);
  const beto = (await atender(almacen, 'beto', { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: 'Bar Beto' }, T0)).estado.jugador;
  const fila = almacen.calles.get(crear.calle.id);
  fila.estado.barrio.anfitrion = beto;
  fila.version += 1;
  const { version } = fila;
  const t = T0 + 60000;
  const r = await atender(almacen, 'beto', { op: 'sincronizar', calle: crear.calle.id, acciones: [{ intervalo: intervaloDesdeMs(t), accion: { tipo: 'configurarCalle', sabotajes: false } }] }, t);
  assert.deepEqual(r.rechazadas, []);
  assert.equal(r.version, version + 1);
  assert.equal(anfitrionDe(r.estado), beto);
});

test('con un servidor sin actualizar se explica, y se sabe qué acción no conoce', async () => {
  const e = calle();
  const guardado = new Map();
  const partida = crearPartidaEnLinea({
    calle: { id: 'c1', codigo: 'ABCDEF', indice: 0 },
    llamar: async (p) => ({ ok: true, estado: copia(e), noProcesadas: [], rechazadas: p.acciones.map((_, n) => ({ n, motivo: 'Acción desconocida.' })) }),
    almacen: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)) },
  });
  assert.deepEqual(partida.info().accionesDesconocidas, []);
  partida.anotar(e.intervalo, { tipo: 'cederAnfitrion', objetivo: BETO });
  const r = await partida.sincronizar();
  assert.deepEqual(r.rechazadas.map((x) => x.motivo), [AVISO_SERVIDOR_ANTIGUO]);
  assert.equal(anfitrionDe(r.estado), ANA, 'todo sigue como estaba');
  assert.deepEqual(partida.info().accionesDesconocidas, ['cederAnfitrion']);
});

// ---------- Interfaz (la parte sin DOM) ----------

test('la regla de la calle mira al anfitrión de verdad, no al local 0', () => {
  const r = bien(ceder(calle(), ANA, BETO));
  assert.deepEqual([estadoRegla(r).esAnfitrion, estadoRegla(r).anfitrion], [false, 'Bar Beto']);
  assert.deepEqual([estadoRegla({ ...r, jugador: BETO }).esAnfitrion, estadoRegla({ ...r, jugador: BETO }).puedeCambiar], [true, true]);
});

test('«Reglas de la calle»: todos ven quién es; el botón de ceder, solo el anfitrión y apagado con su motivo', () => {
  const ver = (e, opciones = {}) => seccionRegla(e, { enLinea: true, ...opciones });
  const boton = /<button[^>]*data-accion="cederAnfitrion"[^>]*>/;
  const e = calle();
  assert.match(ver(e), /Anfitrión: Casa Ana \(tú\)/);
  assert.doesNotMatch(ver(e).match(boton)[0], /disabled/);
  const deBeto = ver({ ...e, jugador: BETO });
  assert.match(deBeto, /Anfitrión: Casa Ana</);
  assert.doesNotMatch(deBeto, boton);
  const cedida = { ...bien(ceder(e, ANA, BETO)), jugador: BETO };
  assert.match(ver(cedida).match(boton)[0], /disabled/);
  assert.match(ver(cedida), /dentro de 10 min/);
  assert.match(ver(cedida), /role="switch"/);
  assert.doesNotMatch(ver({ ...cedida, jugador: ANA }), /role="switch"/);
  assert.match(ver(e, { sinCeder: true }).match(boton)[0], /disabled/);
  assert.match(ver(e, { sinCeder: true }), /servidor aún no se ha actualizado/);
  const sola = crearEstado({ semilla: 1, nombre: 'Sola', ahoraMs: T0, bots: 3 });
  assert.match(ver(sola).match(boton)[0], /disabled/);
  assert.ok(ver(sola).includes(T.anfitrion.sinCandidatos));
  e.locales[ANA].nombre = '<img src=x>';
  assert.doesNotMatch(ver(e), /<img/);
  assert.equal(seccionRegla(e, { enLinea: false }), '');
});

test('avisos y novedades: al nuevo se le dice, a los demás no, y la clave no cambia', () => {
  const r = bien(ceder(calle(), ANA, BETO));
  const [aviso, ...mas] = avisosDeAnfitrion({ ...r, jugador: BETO });
  assert.equal(mas.length, 0);
  assert.match(aviso.texto, /Ahora eres el anfitrión de la calle.*Casa Ana/);
  assert.equal(aviso.clave, avisosDeAnfitrion({ ...saltar(r, 500), jugador: BETO })[0].clave);
  assert.ok(aviso.vigencia > 288, 'también si vuelve al día siguiente');
  assert.deepEqual(avisosDeAnfitrion(r), []);
  assert.deepEqual(avisosDeAnfitrion({ ...r, jugador: CRIS }), []);
  assert.deepEqual(avisosDeAnfitrion(calle()), []);
  const ya = bien(ceder(saltar(r, ESPERA_CESION), BETO, CRIS));
  assert.deepEqual(avisosDeAnfitrion({ ...ya, jugador: BETO }), [], 'si ya lo ha cedido, no');
  assert.equal(textoNovedad(r, { tipo: 'anfitrion', local: ANA, con: BETO }), 'Casa Ana ha cedido el anfitrión de la calle a Bar Beto.');
  assert.doesNotMatch(textoNovedad(r, { tipo: 'anfitrion', local: 9, con: 8 }), /undefined/);
});

test('ningún texto del anfitrión sale vacío ni con «undefined»', () => {
  for (const [clave, x] of Object.entries(T.anfitrion)) {
    const texto = typeof x === 'function' ? x('Uno', 'Dos') : x;
    assert.ok(typeof texto === 'string' && texto.length > 3, clave);
    assert.doesNotMatch(texto, /undefined|null|NaN/, clave);
  }
  for (const e of [calle(), calle({ jugador: BETO }), bien(ceder(calle(), ANA, BETO))]) {
    assert.doesNotMatch(seccionRegla(e, { enLinea: true }), /undefined|NaN/);
    assert.ok(estadoAnfitrion(e).nombre);
  }
});

test('modo desarrollador: se puede ceder el puesto a la vecina ficticia sin tocar la partida', () => {
  const e = { ...bien(ceder(calle(), ANA, BETO)), jugador: ANA };
  const antes = copia(e);
  const { estado, indice } = vecinoDePrueba(e);
  assert.equal(estadoAnfitrion(estado).eres, true);
  assert.ok(estadoAnfitrion(estado).candidatos.includes(indice));
  const r = bien(ceder(estado, ANA, indice));
  assert.equal(anfitrionDe(r), indice);
  assert.equal(avisosDeAnfitrion({ ...r, jugador: indice }).length, 1);
  assert.deepEqual(e, antes);
});

test('el diálogo está en la página con lo que espera panelAnfitrion.js', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['anfitrion', 'anfitrion-titulo', 'anfitrion-cuerpo', 'anfitrion-cerrar']) assert.equal(html.split(`id="${id}"`).length, 2, id);
});
