// Buen vecino, fase S5 (js/sim/vecinos.js, echarMano en js/sim/sabotajes.js, servidor/sync.js y docs/sabotaje.md, sección 15).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearEstado, avanzar, statsIniciales, VERSION_ESTADO } from '../js/sim/estado.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { crearLocal } from '../js/sim/local.js';
import { aplicarAccion, aplicarEnLocal } from '../js/sim/acciones.js';
import { prestigioInicial } from '../js/sim/datos/prestigio.js';
import { SABOTAJES, IDS_SABOTAJES, PROTECCION, PROTECCION_PERFECTO } from '../js/sim/datos/sabotajes.js';
import {
  ATRACCION_RECOMENDAR, DURA_RECOMENDACION, ESPERA_RECOMENDAR, ESPERA_RECOMENDADO, ATRACCION_ALIANZA, PREAVISO_ALIANZA,
  ESPERA_ALIANZA, DURA_PROPUESTA, ESPERA_PROPUESTA, ESPERA_RECHAZO, MANO_MALA_FAMA, ESPERA_MANO,
} from '../js/sim/datos/vecinos.js';
import { malaFama, motivoNoSabotear, ponerSabotaje, sabotajeActivo, sabotajesVacios, vistaParaVecino } from '../js/sim/sabotajes.js';
import {
  admiteVecindad, aliadoDe, alianzaDe, factorVecindad, motivoNoAlianza, motivoNoRecomendar, propuestaDe, recomendacionActiva, sonAliados,
} from '../js/sim/vecinos.js';
import { atender, crearAlmacenMemoria, procesar, vistaPara } from '../servidor/sync.js';
import { crearPartidaEnLinea, AVISO_SERVIDOR_ANTIGUO } from '../js/red/enLinea.js';
import { vecinoDePrueba, irALocal } from '../js/dev/herramientas.js';
import { EPOCA_MS, intervaloDesdeMs } from '../js/sim/tiempo.js';
import { textoNovedad, renderPestana } from '../js/ui/paneles.js';
import { explicarMotivo } from '../js/ui/textosSabotajes.js';
import {
  avisosDeVecinos, compararCartas, etiquetasVecino, explicarMotivoVecino, relacionCon, textoBoton, textoHecho, vecinoValido,
} from '../js/ui/textosVecinos.js';
import { T } from '../js/textos.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000; // medianoche de un día de juego
const DINERO = 1000000;
const copia = (x) => structuredClone(x);
const [ANA, BETO, CRIS, BOT] = [0, 1, 2, 3];

/** Calle con tres personas y un vecino automático detrás, a las 13:00, con dinero, atentas y sin protección. */
function calle({ sabotajes = true, bots = 1 } = {}) {
  const e = crearEstado({ semilla: 7, nombre: 'Casa Ana', ahoraMs: T0, bots, sabotajes });
  ['Bar Beto', 'Mesón Cris'].forEach((nombre, n) => {
    const l = crearLocal(nombre);
    l.prestigio = prestigioInicial();
    l.stats = statsIniciales(e.intervalo);
    e.locales.splice(1 + n, 0, l);
  });
  for (const l of e.locales) {
    if (l.bot) continue;
    l.sabotajes = sabotajesVacios();
    l.defensas = {};
    l.dinero = DINERO;
    delete l.presenteHasta;
  }
  e.intervalo += 13 * 12;
  return e;
}
const bien = (r) => { assert.equal(r.ok, true, r.error); return r.estado; };
const saltar = (e, n) => ({ ...copia(e), intervalo: e.intervalo + n }); // mueve el reloj sin simular
const recomendar = (e, de, objetivo) => aplicarAccion(e, { tipo: 'recomendar', objetivo }, de);
const alianza = (e, de, paso, objetivo) => aplicarAccion(e, { tipo: 'alianza', paso, objetivo }, de);
const echarMano = (e, de, objetivo, resultado = 'bien', uid = sabotajeActivo(e.locales[objetivo])?.uid) => aplicarAccion(e, { tipo: 'echarMano', objetivo, uid, resultado }, de);
/** Calle con Ana y Beto aliados (lo propuso Ana). */
const aliadas = (e = calle()) => bien(alianza(bien(alianza(e, ANA, 'proponer', BETO)), BETO, 'aceptar', ANA));
/** Calle con una broma de Cris en el local de Beto que ya se puede arreglar. */
function conBroma(id = 'mancha') {
  const e = bien(aplicarAccion(calle(), { tipo: 'sabotear', objetivo: BETO, sabotaje: id }, CRIS));
  return saltar(e, SABOTAJES[id].minimo);
}

// ---------- Quién puede ----------

test('solo entre personas con restaurante: ni vecinos automáticos, ni uno mismo, ni índices que no valen', () => {
  const e = calle();
  assert.equal(admiteVecindad(e.locales[ANA]), true);
  assert.equal(admiteVecindad(e.locales[BOT]), false);
  assert.equal(admiteVecindad(undefined), false);
  const acciones = (objetivo) => [
    { tipo: 'recomendar', objetivo }, { tipo: 'alianza', paso: 'proponer', objetivo }, { tipo: 'echarMano', objetivo, uid: 1, resultado: 'bien' },
  ];
  for (const objetivo of [ANA, BOT]) for (const a of acciones(objetivo)) assert.equal(aplicarAccion(e, a, ANA).error, 'Solo se puede con otro jugador.');
  for (const objetivo of [9, -1, '1', 1.5, null, undefined, {}]) {
    for (const a of acciones(objetivo)) assert.equal(aplicarAccion(e, a, ANA).error, 'Ese local no existe.', `${a.tipo} ${objetivo}`);
  }
  // Sin la calle entera (como las lanzan los vecinos automáticos) tampoco rompen nada.
  for (const a of acciones(BETO)) assert.equal(typeof aplicarEnLocal(copia(e.locales[ANA]), a, { intervalo: e.intervalo }), 'string');
});

// ---------- Echar una mano ----------

test('echar una mano: arregla la broma del otro, lo protege, no da dinero y quita mala fama', () => {
  const e = conBroma();
  e.locales[ANA].sabotajes.malaFama = { valor: 25, desde: e.intervalo };
  const antes = copia(e);
  const r = bien(echarMano(e, ANA, BETO));
  assert.deepEqual(e, antes, 'no muta la entrada');
  const s = r.locales[BETO].sabotajes;
  assert.equal(sabotajeActivo(r.locales[BETO]), null);
  assert.deepEqual(s.recibidos.at(-1), { uid: 1, id: 'mancha', intervalo: e.intervalo - SABOTAJES.mancha.minimo, fin: e.intervalo, como: 'limpio', ayuda: ANA });
  assert.equal(s.protegidoHasta, e.intervalo + PROTECCION);
  assert.equal(malaFama(r.locales[ANA], e.intervalo), 25 - MANO_MALA_FAMA);
  assert.deepEqual(r.locales[ANA].vecindad, { mano: { veces: 1, ultima: e.intervalo } });
  assert.deepEqual(r.locales.map((l) => l.dinero), e.locales.map((l) => l.dinero), 'nadie gana ni paga');
  assert.equal(bien(echarMano(e, ANA, BETO, 'perfecto')).locales[BETO].sabotajes.protegidoHasta, e.intervalo + PROTECCION_PERFECTO);
});

test('echar una mano: se puede con los diez sabotajes y aunque el dueño no esté', () => {
  for (const id of IDS_SABOTAJES) {
    const e = calle();
    ponerSabotaje(e, BETO, id, e.intervalo - SABOTAJES[id].minimo);
    e.locales[BETO].presenteHasta = e.intervalo - 5;
    assert.equal(sabotajeActivo(bien(echarMano(e, ANA, BETO)).locales[BETO]), null, id);
  }
});

test('echar una mano: motivos de rechazo', () => {
  const e = conBroma();
  assert.equal(echarMano(calle(), ANA, BETO, 'bien', 1).error, 'Ahora mismo no le hace falta ayuda.');
  assert.equal(echarMano(e, ANA, BETO, 'bien', 7).error, 'Ese sabotaje ya no está.');
  assert.equal(echarMano(e, ANA, BETO, 'fatal').error, 'El resultado del minijuego no es válido.');
  assert.equal(echarMano(saltar(e, -1), ANA, BETO).error, 'Espera, que aún está fresca.');
  assert.equal(echarMano(e, CRIS, BETO).error, 'Esa broma es cosa tuya: que la arregle otro.', 'quien la gastó no la limpia');
  const apagada = copia(e);
  apagada.barrio.sabotaje.activo = false;
  assert.equal(echarMano(apagada, ANA, BETO).error, 'En esta calle no se permiten sabotajes.');
});

test('echar una mano: el mérito y la mala fama cuentan una vez al día; arreglar, siempre', () => {
  let e = conBroma();
  e.locales[ANA].sabotajes.malaFama = { valor: 60, desde: e.intervalo };
  e = bien(echarMano(e, ANA, BETO));
  const tras = malaFama(e.locales[ANA], e.intervalo);
  ponerSabotaje(e, CRIS, 'basura', e.intervalo - 4);
  e = bien(echarMano(e, ANA, CRIS));
  assert.equal(sabotajeActivo(e.locales[CRIS]), null);
  assert.equal(malaFama(e.locales[ANA], e.intervalo), tras);
  assert.equal(e.locales[ANA].vecindad.mano.veces, 1);
  e = saltar(e, ESPERA_MANO);
  ponerSabotaje(e, CRIS, 'basura', e.intervalo - 4);
  assert.deepEqual(bien(echarMano(e, ANA, CRIS)).locales[ANA].vecindad.mano, { veces: 2, ultima: e.intervalo });
});

// ---------- Recomendar ----------

test('recomendar: los dos atraen un poco más durante un rato, sin acumularse y sin dinero', () => {
  const e = calle();
  const r = bien(recomendar(e, ANA, BETO));
  const i = e.intervalo;
  assert.deepEqual(r.locales[ANA].vecindad, { recomienda: { a: BETO, intervalo: i } });
  assert.deepEqual(r.locales[BETO].vecindad, { recomendado: { por: ANA, intervalo: i } });
  for (const k of [ANA, BETO]) {
    assert.equal(factorVecindad(r, r.locales[k], k, i), ATRACCION_RECOMENDAR);
    assert.equal(factorVecindad(r, r.locales[k], k, i + DURA_RECOMENDACION - 1), ATRACCION_RECOMENDAR);
    assert.equal(factorVecindad(r, r.locales[k], k, i + DURA_RECOMENDACION), 1);
    assert.equal(recomendacionActiva(r.locales[k], i + DURA_RECOMENDACION), false);
  }
  assert.equal(factorVecindad(r, r.locales[CRIS], CRIS, i), 1);
  const mutua = bien(recomendar(r, BETO, ANA)); // Beto devuelve el favor
  assert.equal(factorVecindad(mutua, mutua.locales[ANA], ANA, i), ATRACCION_RECOMENDAR, 'no se acumulan');
  assert.deepEqual(mutua.locales.map((l) => l.dinero), e.locales.map((l) => l.dinero));
});

test('recomendar: una al día por persona, dos al día por local y nunca a un local cerrado', () => {
  const e = bien(recomendar(calle(), ANA, BETO));
  assert.match(recomendar(e, ANA, CRIS).error, /^Ya has recomendado a alguien hace poco: espera \d+ min\.$/);
  assert.equal(recomendar(e, CRIS, BETO).error, 'Ya lo han recomendado hace poco: prueba más tarde.');
  const i = e.intervalo;
  assert.equal(motivoNoRecomendar(e, CRIS, BETO, i + ESPERA_RECOMENDADO), null);
  assert.notEqual(motivoNoRecomendar(e, ANA, CRIS, i + ESPERA_RECOMENDAR - 1), null);
  assert.equal(motivoNoRecomendar(e, ANA, CRIS, i + ESPERA_RECOMENDAR), null);
  const cerrado = calle();
  cerrado.locales[BETO].abiertoHasta = cerrado.intervalo;
  assert.equal(recomendar(cerrado, ANA, BETO).error, 'Ahora tiene el local cerrado.');
});

test('recomendar y aliarse no dependen de la regla de los sabotajes', () => {
  const e = calle({ sabotajes: false });
  assert.equal(recomendar(e, ANA, BETO).ok, true);
  assert.equal(sonAliados(aliadas(e), ANA, BETO, e.intervalo), true);
});

// ---------- Alianza ----------

test('alianza: propuesta, aceptación y efecto en los dos', () => {
  const e = calle();
  const i = e.intervalo;
  const p = bien(alianza(e, ANA, 'proponer', BETO));
  assert.equal(propuestaDe(p.locales[ANA], i), BETO);
  assert.equal(alianzaDe(p, ANA, i), null, 'sin aceptar no hay alianza');
  assert.equal(alianza(p, CRIS, 'aceptar', ANA).error, 'Esa propuesta ya no está.', 'solo la acepta quien la recibe');
  assert.equal(alianza(p, BETO, 'proponer', ANA).error, 'Ya te lo ha propuesto: solo tienes que aceptar.');
  const r = bien(alianza(p, BETO, 'aceptar', ANA));
  assert.deepEqual(r.barrio.alianzas, [{ a: ANA, b: BETO, desde: i, fin: null }]);
  assert.equal(propuestaDe(r.locales[ANA], i), null);
  assert.deepEqual([aliadoDe(r, ANA, i), aliadoDe(r, BETO, i), aliadoDe(r, CRIS, i)], [BETO, ANA, null]);
  for (const k of [ANA, BETO]) assert.equal(factorVecindad(r, r.locales[k], k, i + 5000), ATRACCION_ALIANZA, 'dura hasta que se rompe');
  const recomendada = bien(recomendar(r, ANA, BETO));
  assert.equal(factorVecindad(recomendada, recomendada.locales[ANA], ANA, i), ATRACCION_RECOMENDAR * ATRACCION_ALIANZA);
});

test('alianza: impide las bromas entre los dos, en los dos sentidos, y no con terceros', () => {
  const e = aliadas();
  const i = e.intervalo;
  const motivo = 'Sois aliados: entre vosotros no hay bromas.';
  assert.equal(motivoNoSabotear(e, ANA, BETO, 'mancha', i), motivo);
  assert.equal(motivoNoSabotear(e, BETO, ANA, 'mancha', i), motivo);
  assert.equal(explicarMotivo(motivo).tipo, 'aliados');
  assert.equal(motivoNoSabotear(e, ANA, CRIS, 'mancha', i), null);
  const r = bien(aplicarAccion(e, { tipo: 'sabotear', objetivo: CRIS, sabotaje: 'mancha' }, ANA));
  assert.equal(sonAliados(r, ANA, BETO, i), true, 'gastarle una broma a un tercero no la rompe');
});

test('alianza: romperla avisa, tarda un día, y quien la rompe espera otro para tener otra', () => {
  let e = aliadas();
  const i = e.intervalo;
  e = bien(alianza(e, BETO, 'romper', ANA));
  const fin = i + PREAVISO_ALIANZA;
  assert.deepEqual(e.barrio.alianzas, [{ a: ANA, b: BETO, desde: i, fin, rompe: BETO }]);
  assert.equal(alianza(e, ANA, 'romper', BETO).error, 'La alianza ya se está acabando.');
  assert.equal(alianza(e, ANA, 'proponer', CRIS).error, 'Ya tienes una alianza: solo puede haber una.');
  assert.notEqual(motivoNoSabotear(e, BETO, ANA, 'mancha', fin - 1), null, 'sigue en pie hasta el final');
  assert.equal(factorVecindad(e, e.locales[ANA], ANA, fin - 1), ATRACCION_ALIANZA);
  assert.equal(motivoNoSabotear(e, BETO, ANA, 'mancha', fin), null);
  assert.equal(factorVecindad(e, e.locales[ANA], ANA, fin), 1);
  // Al otro no le cuesta nada; quien la rompió espera.
  assert.equal(motivoNoAlianza(e, ANA, 'proponer', CRIS, fin), null);
  assert.match(motivoNoAlianza(e, BETO, 'proponer', CRIS, fin), /^Has roto una alianza hace poco: espera \d+ min\.$/);
  assert.equal(motivoNoAlianza(e, CRIS, 'proponer', BETO, fin), 'Ha roto una alianza hace poco: todavía no puede tener otra.');
  assert.equal(motivoNoAlianza(e, BETO, 'proponer', CRIS, fin + ESPERA_ALIANZA), null);
  // La que ya acabó se borra al formar otra.
  const luego = saltar(e, PREAVISO_ALIANZA);
  const otra = bien(alianza(bien(alianza(luego, ANA, 'proponer', CRIS)), CRIS, 'aceptar', ANA));
  assert.deepEqual(otra.barrio.alianzas, [{ a: ANA, b: CRIS, desde: fin, fin: null }]);
});

test('alianza: una por persona, también al aceptar', () => {
  const e = aliadas();
  assert.equal(alianza(e, ANA, 'proponer', BETO).error, 'Ya sois aliados.');
  assert.equal(alianza(e, ANA, 'proponer', CRIS).error, 'Ya tienes una alianza: solo puede haber una.');
  assert.equal(alianza(e, CRIS, 'proponer', ANA).error, 'Ya tiene una alianza con otro vecino.');
  // Cris se lo propone a Ana y a la vez Ana se alía con Beto: esa propuesta ya no se puede aceptar, pero sí rechazar.
  let doble = bien(alianza(calle(), CRIS, 'proponer', ANA));
  doble = aliadas(doble);
  assert.equal(alianza(doble, ANA, 'aceptar', CRIS).error, 'Ya tienes una alianza: solo puede haber una.');
  assert.equal(propuestaDe(bien(alianza(doble, ANA, 'rechazar', CRIS)).locales[CRIS], doble.intervalo), null);
});

test('alianza: retirar, rechazar, esperas y caducidad de las propuestas', () => {
  const e = calle();
  const i = e.intervalo;
  const p = bien(alianza(e, ANA, 'proponer', BETO));
  assert.equal(alianza(p, ANA, 'proponer', CRIS).error, 'Ya tienes una propuesta esperando respuesta.');
  assert.equal(motivoNoAlianza(p, BETO, 'aceptar', ANA, i + DURA_PROPUESTA - 1), null);
  assert.equal(motivoNoAlianza(p, BETO, 'aceptar', ANA, i + DURA_PROPUESTA), 'Esa propuesta ya no está.');
  const retirada = bien(alianza(p, ANA, 'retirar', BETO));
  assert.equal(alianza(retirada, ANA, 'retirar', BETO).error, 'No le has propuesto ninguna alianza.');
  assert.match(alianza(retirada, ANA, 'proponer', CRIS).error, /^Acabas de hacer otra propuesta: espera \d+ min\.$/);
  assert.equal(motivoNoAlianza(retirada, ANA, 'proponer', CRIS, i + ESPERA_PROPUESTA), null);
  const no = bien(alianza(p, BETO, 'rechazar', ANA));
  assert.deepEqual(no.locales[ANA].vecindad.rechazo, { a: BETO, intervalo: i });
  assert.match(motivoNoAlianza(no, ANA, 'proponer', BETO, i + ESPERA_PROPUESTA), /^Te ha dicho que no hace poco: espera \d+ min\.$/);
  assert.equal(motivoNoAlianza(no, ANA, 'proponer', CRIS, i + ESPERA_PROPUESTA), null, 'a otro sí');
  assert.equal(motivoNoAlianza(no, ANA, 'proponer', BETO, i + ESPERA_RECHAZO), null);
  assert.equal(motivoNoAlianza(no, BETO, 'proponer', ANA, i), null, 'quien dijo que no puede cambiar de idea');
  assert.equal(alianza(e, ANA, 'romper', BETO).error, 'No sois aliados.');
  for (const paso of ['casarse', undefined, null, ['proponer'], '__proto__']) assert.equal(alianza(e, ANA, paso, BETO).error, 'Ese paso no existe.');
});

// ---------- Simulación ----------

test('la simulación nota la alianza y sin nada de esto da lo mismo que siempre', () => {
  const e = calle();
  const sin = avanzar(e, e.intervalo + 144).estado;
  const conVacio = copia(e);
  conVacio.barrio.alianzas = [];
  conVacio.locales[ANA].vecindad = {};
  const vacio = avanzar(conVacio, e.intervalo + 144).estado;
  delete vacio.barrio.alianzas;
  delete vacio.locales[ANA].vecindad;
  assert.deepEqual(vacio, sin);
  const con = avanzar(aliadas(e), e.intervalo + 144).estado;
  assert.notDeepEqual(con.locales[ANA].stats, sin.locales[ANA].stats);
  assert.deepEqual(avanzar(aliadas(e), e.intervalo + 144).estado, con, 'determinista');
  // Avanzar de golpe o a trozos da lo mismo, también cuando la alianza acaba a mitad.
  const rota = bien(alianza(aliadas(e), ANA, 'romper', BETO));
  let trozos = rota;
  while (trozos.intervalo < rota.intervalo + 320) trozos = avanzar(trozos, trozos.intervalo + 32).estado;
  assert.deepEqual(trozos, avanzar(rota, rota.intervalo + 320).estado);
});

test('sin subir la versión: una partida v13 sin los campos vale tal cual y migrar conserva los nuevos', () => {
  assert.equal(VERSION_ESTADO, 14); // la de comercio (C2): las acciones de buen vecino no la han subido
  const e = calle();
  assert.equal('alianzas' in e.barrio, false);
  assert.equal(e.locales.some((l) => 'vecindad' in l), false);
  assert.equal(alianzaDe(e, ANA, e.intervalo), null);
  assert.equal(factorVecindad(e, e.locales[ANA], ANA, e.intervalo), 1);
  assert.equal(relacionCon(e, BETO).aliado, false);
  const con = bien(recomendar(aliadas(e), ANA, BETO));
  const migrado = migrarEstado(12, { ...copia(con), version: 12 });
  assert.deepEqual(migrado.barrio.alianzas, con.barrio.alianzas);
  assert.deepEqual(migrado.locales[ANA].vecindad, con.locales[ANA].vecindad);
});

test('al traspasar el local se conserva: es de la persona', () => {
  const e = bien(recomendar(aliadas(), ANA, BETO));
  const otro = irALocal(e, { linea: 'restaurante', categoria: 2 });
  assert.deepEqual((otro.estado ?? otro).locales[ANA].vecindad, e.locales[ANA].vecindad);
});

// ---------- Servidor ----------

test('la vista de los demás no cuenta a quién se le ha propuesto una alianza ni los «no»', () => {
  const p = bien(alianza(calle(), ANA, 'proponer', BETO));
  assert.deepEqual(vistaPara(p, BETO).locales[ANA].vecindad, { propuesta: { a: BETO, intervalo: p.intervalo } });
  assert.deepEqual(vistaPara(p, CRIS).locales[ANA].vecindad, {});
  assert.deepEqual(vistaPara(p, ANA).locales[ANA], p.locales[ANA]);
  const no = bien(alianza(p, BETO, 'rechazar', ANA));
  assert.deepEqual(vistaPara(no, BETO).locales[ANA].vecindad, {});
  assert.equal('vecindad' in vistaParaVecino(p.locales[CRIS], p.intervalo, ANA), false, 'sin nada, no aparece');
});

test('el servidor rehace las acciones con el mismo resultado que el navegador, viendo cada uno solo lo suyo', () => {
  let real = conBroma();
  const pasos = [
    [ANA, { tipo: 'echarMano', objetivo: BETO, uid: 1, resultado: 'perfecto' }],
    [ANA, { tipo: 'recomendar', objetivo: CRIS }],
    [BETO, { tipo: 'alianza', paso: 'proponer', objetivo: ANA }],
    [ANA, { tipo: 'alianza', paso: 'aceptar', objetivo: BETO }],
    [CRIS, { tipo: 'alianza', paso: 'proponer', objetivo: ANA }], // rechazada: Ana ya tiene una
    [ANA, { tipo: 'sabotear', objetivo: BETO, sabotaje: 'mancha' }], // rechazada: son aliados
    [BETO, { tipo: 'alianza', paso: 'romper', objetivo: ANA }],
  ];
  const rechazos = [];
  for (const [quien, accion] of pasos) {
    const cuando = real.intervalo + 1;
    const vista = copia(vistaPara(real, quien));
    const enNavegador = avanzar(vista, cuando).estado;
    const prediccion = aplicarAccion(enNavegador, accion);
    const r = procesar(copia(real), quien, [{ n: 0, intervalo: cuando, accion }], cuando);
    real = r.estado;
    const motivo = r.rechazadas[0]?.motivo ?? null;
    assert.equal(prediccion.ok ? null : prediccion.error, motivo, accion.tipo);
    if (motivo) { rechazos.push(motivo); continue; }
    const visto = vistaPara(real, quien);
    assert.deepEqual(prediccion.estado.barrio, visto.barrio);
    assert.deepEqual(prediccion.estado.locales[quien].vecindad, visto.locales[quien].vecindad);
    assert.deepEqual(prediccion.estado.locales.map((l) => l.dinero), visto.locales.map((l) => l.dinero));
  }
  assert.deepEqual(rechazos, ['Ya tiene una alianza con otro vecino.', 'Sois aliados: entre vosotros no hay bromas.']);
  assert.deepEqual(real.registro.filter((x) => x.con !== undefined).map(({ tipo, local, con, id }) => [tipo, local, con, id]), [
    ['mano', ANA, BETO, 'mancha'], ['recomendacion', ANA, CRIS, undefined], ['alianza', ANA, BETO, undefined], ['alianza_rota', BETO, ANA, undefined],
  ]);
});

test('una calle por el servidor: proponer, aceptar, y la broma que ya no se puede gastar', async () => {
  const almacen = crearAlmacenMemoria();
  const crear = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 0, sabotajes: true }, T0, 5);
  const unir = await atender(almacen, 'beto', { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
  const [ana, beto] = [crear.estado.jugador, unir.estado.jugador];
  let t = T0;
  const mandar = (u, accion) => {
    t += 60000;
    return atender(almacen, u, { op: 'sincronizar', calle: crear.calle.id, acciones: [{ intervalo: intervaloDesdeMs(t), accion }] }, t);
  };
  assert.deepEqual((await mandar('ana', { tipo: 'alianza', paso: 'proponer', objetivo: beto })).rechazadas, []);
  const r = await mandar('beto', { tipo: 'alianza', paso: 'aceptar', objetivo: ana });
  assert.deepEqual(r.rechazadas, []);
  assert.equal(r.estado.version, VERSION_ESTADO);
  assert.equal(sonAliados(r.estado, ana, beto, r.estado.intervalo), true);
  assert.deepEqual((await mandar('beto', { tipo: 'sabotear', objetivo: ana, sabotaje: 'mancha' })).rechazadas, [{ n: 0, motivo: 'Sois aliados: entre vosotros no hay bromas.' }]);
});

test('con un servidor sin actualizar, aunque tenga la misma versión del estado, se explica', async () => {
  const e = calle();
  const guardado = new Map();
  const partida = crearPartidaEnLinea({
    calle: { id: 'c1', codigo: 'ABCDEF', indice: 0 },
    llamar: async (p) => ({ ok: true, estado: copia(e), noProcesadas: [], rechazadas: p.acciones.map((_, n) => ({ n, motivo: 'Acción desconocida.' })) }),
    almacen: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)) },
  });
  assert.equal(partida.info().faltanAcciones, false);
  partida.anotar(e.intervalo, { tipo: 'recomendar', objetivo: BETO });
  assert.deepEqual((await partida.sincronizar()).rechazadas.map((x) => x.motivo), [AVISO_SERVIDOR_ANTIGUO]);
  assert.equal(partida.info().servidorAntiguo, false);
  assert.equal(partida.info().faltanAcciones, true);
});

// ---------- Interfaz (la parte sin DOM) ----------

test('espiar la carta: los platos que sirve frente a los tuyos, sin cambiar nada', () => {
  const e = calle();
  const [yo, otro] = [e.locales[ANA], e.locales[BETO]];
  const servidos = Object.keys(otro.platos).filter((id) => otro.platos[id].desbloqueado && otro.platos[id].activo);
  assert.ok(servidos.length >= 2);
  const [a, b] = servidos;
  otro.platos[a].precio = yo.platos[a].precio + 50;
  yo.platos[b].activo = false;
  otro.platos.cafe_churros = { ...otro.platos.cafe_churros, desbloqueado: true, activo: false }; // lo tiene, pero no lo sirve
  const antes = copia(e);
  const c = compararCartas(yo, otro);
  assert.deepEqual(e, antes);
  assert.deepEqual(c.platos.map((p) => p.id), servidos);
  assert.equal(c.platos.find((p) => p.id === a).diferencia, 50);
  assert.deepEqual([c.platos.find((p) => p.id === b).mio, c.platos.find((p) => p.id === b).diferencia], [null, null]);
  otro.platos[a].activo = false;
  assert.equal(compararCartas(yo, otro).soloMios.length, 1);
  for (const id of servidos) otro.platos[id].activo = false;
  assert.deepEqual(compararCartas(yo, otro).platos, []);
  assert.equal(compararCartas(yo, otro).mediaSuya, 0);
});

test('la pestaña Calle ofrece «Buen vecino» solo con otros jugadores y con conexión, y enseña las alianzas', () => {
  const e = bien(alianza(calle(), BETO, 'proponer', ANA));
  const html = (estado, enLinea) => renderPestana('calle', estado, null, null, { enLinea, miembros: [], ahora: T0 });
  assert.deepEqual([...html(e, true).matchAll(/data-vecino="(\d)"/g)].map((m) => Number(m[1])).sort(), [BETO, CRIS]);
  assert.equal(html(e, false).includes('data-vecino='), false);
  assert.ok(html(e, true).includes(T.vecinos.botonPropone));
  const nombre = copia(aliadas());
  nombre.locales[BETO].nombre = '<b>Beto</b>';
  assert.ok(html(nombre, true).includes('Aliado de &lt;b&gt;Beto'));
  assert.equal(html(nombre, true).includes('Aliado de <b>'), false);
});

test('botones, etiquetas, novedades y motivos', () => {
  const e = calle();
  assert.deepEqual([ANA, BETO, CRIS, BOT].map((k) => vecinoValido(e, k)), [false, true, true, false]);
  assert.equal(textoBoton(e, BETO), T.vecinos.boton);
  assert.equal(textoBoton(conBroma(), BETO), T.vecinos.botonAyuda);
  assert.deepEqual(etiquetasVecino(e, BETO), []);
  const hecho = bien(recomendar(aliadas(bien(echarMano(conBroma(), ANA, BETO))), ANA, BETO));
  assert.deepEqual(etiquetasVecino(hecho, ANA).map((x) => x.id), ['alianza', 'recomendado', 'mano']);
  assert.deepEqual(etiquetasVecino(hecho, BOT), []);
  const registro = (r) => textoNovedad(e, { intervalo: 1, local: ANA, con: BETO, ...r });
  assert.equal(registro({ tipo: 'mano', id: 'mancha' }), `Casa Ana le ha echado una mano a Bar Beto (${SABOTAJES.mancha.nombre.toLowerCase()}).`);
  for (const tipo of ['recomendacion', 'alianza', 'alianza_rota']) assert.match(registro({ tipo }), /Casa Ana.*Bar Beto/);
  assert.match(registro({ tipo: 'alianza', con: 99 }), /un vecino/);
  for (const paso of ['proponer', 'retirar', 'aceptar', 'rechazar', 'romper']) assert.match(textoHecho({ tipo: 'alianza', paso, objetivo: BETO }, e), /Bar Beto/);
  assert.equal(textoHecho({ tipo: 'renombrar' }, e), null);
  assert.equal(explicarMotivoVecino('Ya has recomendado a alguien hace poco: espera 3 min.').icono, '⏳');
  assert.equal(explicarMotivoVecino('Algo nuevo.').texto, 'Algo nuevo.');
  assert.equal(/ataque|enemig|daño/i.test(JSON.stringify(T.vecinos, (k, v) => (typeof v === 'function' ? String(v) : v))), false);
});

test('avisos: lo que te hacen los demás, una clave por suceso, y nada de lo que haces tú', () => {
  const para = (e, jugador) => avisosDeVecinos(copia(vistaPara(e, jugador)));
  assert.deepEqual(para(calle(), ANA), []);
  const p = bien(alianza(calle(), ANA, 'proponer', BETO));
  assert.deepEqual(para(p, BETO).map((x) => x.clave), [`prop:${ANA}:${p.intervalo}`]);
  assert.deepEqual([...para(p, ANA), ...para(p, CRIS)], []);
  assert.deepEqual(para(bien(alianza(p, BETO, 'rechazar', ANA)), ANA).map((x) => x.clave), [`no:${BETO}:${p.intervalo}`]);
  const si = bien(alianza(p, BETO, 'aceptar', ANA));
  assert.deepEqual(para(si, ANA).map((x) => x.clave), [`si:${BETO}:${p.intervalo}`]);
  assert.deepEqual(para(si, BETO), []);
  const rota = bien(alianza(si, ANA, 'romper', BETO));
  assert.deepEqual(para(rota, BETO).map((x) => x.clave), [`rota:${ANA}:${p.intervalo + PREAVISO_ALIANZA}`]);
  assert.match(para(rota, BETO)[0].texto, /Casa Ana/);
  assert.deepEqual(para(bien(recomendar(calle(), ANA, BETO)), BETO).map((x) => x.clave), [`rec:${ANA}:${p.intervalo}`]);
  const ayudado = bien(echarMano(conBroma(), ANA, BETO));
  assert.deepEqual(para(ayudado, BETO).map((x) => x.clave), [`mano:1:${ayudado.intervalo}`]);
});

test('modo desarrollador: la vecina ficticia permite probar las cuatro cosas sin tocar la partida', () => {
  const e = calle();
  const antes = copia(e);
  const { estado, indice } = vecinoDePrueba(e, { conBroma: true, propone: true });
  assert.deepEqual(e, antes);
  assert.equal(relacionCon(estado, indice).propone, true);
  let r = bien(echarMano(estado, ANA, indice));
  r = bien(recomendar(r, ANA, indice));
  r = bien(alianza(r, ANA, 'aceptar', indice));
  assert.equal(relacionCon(r, indice).aliado, true);
  const aliada = vecinoDePrueba(e, { aliado: true });
  assert.equal(motivoNoSabotear(aliada.estado, ANA, aliada.indice, 'mancha', aliada.estado.intervalo), 'Sois aliados: entre vosotros no hay bromas.');
  // Con mi propuesta, la vecina puede contestar (el botón «Que acepte» del diálogo de prueba).
  const limpia = vecinoDePrueba(e);
  const propuesta = bien(alianza(limpia.estado, ANA, 'proponer', limpia.indice));
  assert.equal(relacionCon(bien(alianza(propuesta, limpia.indice, 'aceptar', ANA)), limpia.indice).aliado, true);
});

test('el diálogo está en la página con lo que espera panelVecinos.js', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['vecinos', 'vecinos-titulo', 'vecinos-cuerpo', 'vecinos-cerrar']) assert.equal(html.split(`id="${id}"`).length, 2, id);
});
