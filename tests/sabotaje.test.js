// Sabotajes entre jugadores, fase S1 (js/sim/sabotajes.js, servidor/sync.js y docs/sabotaje.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, statsIniciales, VERSION_ESTADO } from '../js/sim/estado.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { crearLocal } from '../js/sim/local.js';
import { analizarPlano } from '../js/sim/plano.js';
import { aplicarAccion, aplicarEnLocal } from '../js/sim/acciones.js';
import { avanzarCalle, marcarPresencia, GRACIA_INTERVALOS } from '../js/sim/sinConexion.js';
import { prestigioInicial } from '../js/sim/datos/prestigio.js';
import {
  SABOTAJES, IDS_SABOTAJES, FINALES_SABOTAJE, VENTANA, PROTECCION, PROTECCION_PERFECTO, PROTECCION_LLEGADA, PROTECCION_TRASPASO,
  ESPERA_ENVIOS, ESPERA_TIPO, ESPERA_OBJETIVO, MARGEN_ATENTO, MAX_RETRASO, ESPERA_REGLA, MAX_HISTORIAL_SABOTAJES,
  MALA_FAMA_SUMA, MALA_FAMA_BAJA, MALA_FAMA_VETO, DURACION_REVANCHA, CENA_DESDE, CENA_HASTA,
} from '../js/sim/datos/sabotajes.js';
import { DEFENSAS, IDS_DEFENSAS, REARME_ALARMA, DURACION_VIGILANTE } from '../js/sim/datos/defensas.js';
import { OBJETOS } from '../js/sim/datos/objetos.js';
import {
  NEUTRO, efectosSabotaje, analisisConSabotaje, factorMalaFama, malaFama, atento, sabotajeActivo, sabotajesVacios, motivoNoSabotear,
  costeSabotaje, costeArreglo, costeDefensa, defensaLista, ponerSabotaje, sabotajesAlReabrir, vistaParaVecino, duracionSabotaje,
} from '../js/sim/sabotajes.js';
import { atender, crearAlmacenMemoria, procesar, vistaPara } from '../servidor/sync.js';
import { crearPartidaEnLinea, AVISO_SERVIDOR_ANTIGUO } from '../js/red/enLinea.js';
import { forzarSabotaje, alternarDefensa, fijarMalaFama, irALocal, desbloquearTodo } from '../js/dev/herramientas.js';
import { EPOCA_MS, MS_POR_INTERVALO, intervaloDesdeMs } from '../js/sim/tiempo.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000; // medianoche de un día de juego
const DINERO = 1000000;
const HORA = 12;
const copia = (x) => structuredClone(x);
const [ANA, BETO, CRIS] = [0, 1, 2];

/** Calle con tres personas (y los bots que se pidan, detrás), sin protección, con dinero y siempre atentas. */
function calle({ bots = 0, sabotajes = true, hora = 13 } = {}) {
  const e = crearEstado({ semilla: 7, nombre: 'Casa Ana', ahoraMs: T0, bots, sabotajes });
  for (const nombre of ['Bar Beto', 'Mesón Cris']) {
    const l = crearLocal(nombre);
    l.prestigio = prestigioInicial();
    l.stats = statsIniciales(e.intervalo);
    e.locales.splice(e.locales.findIndex((x) => x.bot) < 0 ? e.locales.length : e.locales.findIndex((x) => x.bot), 0, l);
  }
  for (const l of e.locales) {
    if (l.bot) continue;
    l.sabotajes = sabotajesVacios();
    l.defensas = {};
    l.dinero = DINERO;
    delete l.presenteHasta;
  }
  e.intervalo += hora * HORA;
  return e;
}
const sabotear = (e, de, objetivo, sabotaje = 'mancha') => aplicarAccion(e, { tipo: 'sabotear', objetivo, sabotaje }, de);
const bien = (r) => { assert.equal(r.ok, true, r.error); return r.estado; };
const saltar = (e, n) => ({ ...copia(e), intervalo: e.intervalo + n }); // mueve el reloj sin simular

// ---------- Catálogo ----------

test('catálogo: diez sabotajes y cuatro defensas, con ids propios y valores suaves', () => {
  assert.deepEqual(IDS_SABOTAJES, ['mancha', 'resena_falsa', 'moscas', 'basura', 'palomas', 'reserva_fantasma', 'proveedor', 'apagon', 'ruido', 'inspeccion']);
  assert.deepEqual(IDS_DEFENSAS, ['videocamara', 'antigrafiti', 'alarma', 'vigilante']);
  for (const id of IDS_DEFENSAS) assert.equal(OBJETOS[id], undefined, `${id} ya es un objeto`);
  for (const id of IDS_SABOTAJES) {
    const s = SABOTAJES[id];
    assert.equal(s.id, id);
    assert.ok(Object.keys(s.efecto).every((k) => k in NEUTRO), id);
    assert.ok(s.dura > 0 && s.dura <= 48 && Number.isInteger(s.dura), id);
    assert.ok(s.maximo < 10, `${id}: menos del 1 % de un día`);
    assert.ok(s.coste >= 2 * s.maximo, `${id}: cuesta al menos el doble de lo que quita`);
  }
  for (const id of IDS_DEFENSAS) {
    assert.equal(DEFENSAS[id].precios.length, 5);
    for (const p of DEFENSAS[id].precios) assert.ok(Number.isInteger(p) && p > 0);
  }
});

// ---------- Acción válida ----------

test('sabotear: cobra al autor, pone el sabotaje en el otro y no toca nada más', () => {
  const e = calle();
  const { coste } = costeSabotaje(e, ANA, BETO, 'mancha', e.intervalo);
  const antes = copia(e);
  const r = bien(sabotear(e, ANA, BETO));
  assert.deepEqual(e, antes, 'no muta la entrada');
  assert.equal(coste, 1000, '25 ‰ de los ingresos mínimos de un bar');
  assert.equal(r.locales[ANA].dinero, DINERO - coste);
  assert.equal(r.locales[BETO].dinero, DINERO);
  const activo = sabotajeActivo(r.locales[BETO]);
  assert.deepEqual({ ...activo, semilla: 0 }, { uid: 1, id: 'mancha', inicio: e.intervalo, queda: 48, semilla: 0 });
  assert.ok(Number.isInteger(activo.semilla) && activo.semilla >= 0);
  assert.deepEqual(r.locales[ANA].sabotajes.enviados, [{ id: 'mancha', a: BETO, intervalo: e.intervalo, coste, resultado: 'hecho' }]);
  assert.deepEqual(r.locales[CRIS], e.locales[CRIS]);
  // Vale en los demás igual que en el primero, y el mismo sabotaje pone siempre la misma semilla, lo lance quien lo lance.
  assert.equal(sabotajeActivo(bien(sabotear(e, CRIS, BETO)).locales[BETO]).semilla, activo.semilla);
});

test('caduca solo: al acabar su tiempo queda apuntado y protege el local', () => {
  const e = bien(sabotear(calle(), ANA, BETO, 'moscas'));
  const casi = avanzar(e, e.intervalo + 23).estado;
  assert.equal(sabotajeActivo(casi.locales[BETO]).queda, 1);
  const fin = avanzar(e, e.intervalo + 24).estado;
  const s = fin.locales[BETO].sabotajes;
  assert.equal(sabotajeActivo(fin.locales[BETO]), null);
  assert.deepEqual(s.recibidos, [{ uid: 1, id: 'moscas', intervalo: e.intervalo, fin: e.intervalo + 24, como: 'tiempo' }]);
  assert.equal(s.protegidoHasta, e.intervalo + 24 + PROTECCION);
});

// ---------- Rechazos ----------

test('cada motivo de rechazo, sin cobrar nada', () => {
  const i = calle().intervalo;
  const casos = [
    ['Ese sabotaje no existe.', () => {}, BETO, 'bomba'],
    ['Ese sabotaje no existe.', () => {}, BETO, '__proto__'],
    ['Ese sabotaje no existe.', () => {}, BETO, ['mancha']],
    ['Ese local no existe.', () => {}, 9, 'mancha'],
    ['Ese local no existe.', () => {}, -1, 'mancha'],
    ['Ese local no existe.', () => {}, '1', 'mancha'],
    ['Ese local no existe.', () => {}, undefined, 'mancha'],
    ['Solo se puede gastar una broma a otro jugador.', () => {}, ANA, 'mancha'],
    ['Solo se puede gastar una broma a otro jugador.', () => {}, 3, 'mancha'], // un vecino automático
    ['En esta calle no se permiten sabotajes.', (e) => { e.barrio.sabotaje.activo = false; }, BETO, 'mancha'],
    ['En esta calle no se permiten sabotajes.', (e) => { delete e.barrio.sabotaje; }, BETO, 'mancha'],
    ['Ahora no está: sería jugar sucio.', (e) => { e.locales[BETO].presenteHasta = i - MARGEN_ATENTO + GRACIA_INTERVALOS; }, BETO, 'mancha'],
    ['Ya tiene bastante con lo que tiene.', (e) => ponerSabotaje(e, BETO, 'ruido', i), BETO, 'mancha'],
    ['Está sobre aviso: prueba más tarde.', (e) => { e.locales[BETO].sabotajes.protegidoHasta = i + 1; }, BETO, 'mancha'],
    ['Está sobre aviso: prueba más tarde.', (e) => { e.locales[BETO].defensas.vigilante = { hasta: i + 1 }; }, BETO, 'mancha'],
    ['Está sobre aviso: prueba más tarde.', (e) => {
      e.locales[BETO].sabotajes.recibidos = [1, 2].map((uid) => ({ uid, id: 'ruido', intervalo: i - VENTANA + 1, fin: i - 200, como: 'tiempo' }));
    }, BETO, 'mancha'],
    ['Bastante tiene ya con sus deudas.', (e) => { e.locales[BETO].dinero = -1; }, BETO, 'mancha'],
    ['Es un local mucho más pequeño que el tuyo.', (e) => { e.locales[ANA].records = { mejorDiaClientes: 0, mejorDiaIngresos: 500000 }; }, BETO, 'mancha'],
    ['Con vigilante en la puerta no puedes hacer gamberradas.', (e) => { e.locales[ANA].defensas.vigilante = { hasta: i + 1 }; }, BETO, 'mancha'],
    ['Todo el barrio te vigila.', (e) => { e.locales[ANA].sabotajes.malaFama = { valor: MALA_FAMA_VETO, desde: i }; }, BETO, 'mancha'],
    ['Aquí no tendría gracia.', () => {}, BETO, 'apagon'], // es la una de la tarde
    ['Aquí no tendría gracia.', () => {}, BETO, 'palomas'], // el bar no tiene terraza
    ['No tienes dinero suficiente.', (e) => { e.locales[ANA].dinero = 999; }, BETO, 'mancha'],
  ];
  for (const [motivo, preparar, objetivo, id] of casos) {
    const e = calle({ bots: 2 });
    preparar(e);
    const antes = copia(e);
    assert.equal(motivoNoSabotear(e, ANA, objetivo, id, i), motivo);
    // Con la calle de verdad, como en el servidor: un rechazo no puede haber tocado nada.
    assert.equal(aplicarEnLocal(e.locales[ANA], { tipo: 'sabotear', objetivo, sabotaje: id }, { intervalo: i, estado: e, indice: ANA }), motivo);
    assert.deepEqual(e, antes, motivo);
  }
});

test('palomas solo con terraza y apagón solo a la hora de cenar', () => {
  const e = calle();
  const cena = calle({ hora: 0 });
  cena.intervalo += CENA_DESDE / 5;
  assert.equal(motivoNoSabotear(cena, ANA, BETO, 'apagon', cena.intervalo), null);
  assert.equal(motivoNoSabotear(cena, ANA, BETO, 'apagon', cena.intervalo - 1), 'Aquí no tendría gracia.');
  const fin = cena.intervalo + (CENA_HASTA - CENA_DESDE) / 5;
  assert.equal(motivoNoSabotear(cena, ANA, BETO, 'apagon', fin - 1), null);
  assert.equal(motivoNoSabotear(cena, ANA, BETO, 'apagon', fin), 'Aquí no tendría gracia.');
  // Un local con todo construido sí tiene terraza.
  const grande = irALocal(crearEstado({ semilla: 7, nombre: 'x', ahoraMs: T0 }), { categoria: 1, todoConstruido: true }).locales[0];
  assert.ok(analizarPlano(grande).plazasTerraza > 0);
  e.locales[BETO] = { ...grande, sabotajes: sabotajesVacios(), defensas: {} };
  assert.equal(motivoNoSabotear(e, ANA, BETO, 'palomas', e.intervalo), null);
});

test('sin la calle delante no se puede sabotear, y las acciones desconocidas siguen fallando con su mensaje', () => {
  const e = calle();
  assert.equal(aplicarEnLocal(e.locales[ANA], { tipo: 'sabotear', objetivo: BETO, sabotaje: 'mancha' }), 'Ahora no se puede gastar una broma.');
  assert.equal(aplicarAccion(e, { tipo: 'quemarLocal', objetivo: BETO }, ANA).error, 'Acción desconocida.');
});

// ---------- Coste y tamaños ----------

test('coste según el tamaño: referencia mayor, recargo del grande y suelo para el pequeño', () => {
  const e = calle();
  const i = e.intervalo;
  const record = (l, x) => { l.records = { mejorDiaClientes: 0, mejorDiaIngresos: x }; };
  record(e.locales[ANA], 240000); // referencia 120 000, tres veces la de Beto: con recargo
  assert.deepEqual(costeSabotaje(e, ANA, BETO, 'mancha', i), { coste: 4500, revancha: false });
  assert.deepEqual(costeSabotaje(e, BETO, ANA, 'mancha', i), { coste: 1500, revancha: false }, 'el pequeño paga sobre la mitad del grande');
  assert.equal(motivoNoSabotear(e, ANA, BETO, 'mancha', i), null);
  record(e.locales[ANA], 400000); // justo cinco veces
  assert.equal(motivoNoSabotear(e, ANA, BETO, 'mancha', i), null);
  record(e.locales[ANA], 400002);
  assert.equal(motivoNoSabotear(e, ANA, BETO, 'mancha', i), 'Es un local mucho más pequeño que el tuyo.');
  assert.equal(motivoNoSabotear(e, BETO, ANA, 'mancha', i), null, 'al revés sí');
  for (const id of IDS_SABOTAJES) assert.ok(Number.isInteger(costeSabotaje(e, ANA, BETO, id, i).coste));
});

// ---------- Enfriamientos y topes ----------

test('enfriamientos: entre dos bromas, el mismo sabotaje, la misma persona y dos al día', () => {
  const e = bien(sabotear(calle(), ANA, BETO));
  const i = e.intervalo;
  const espera = (estado, a, id, k) => motivoNoSabotear(estado, ANA, a, id, k);
  const libre = copia(e); // Beto, limpio: solo cuentan las esperas de Ana
  libre.locales[BETO].sabotajes = sabotajesVacios();
  assert.match(espera(libre, CRIS, 'ruido', i + ESPERA_ENVIOS - 1), /^Tienes que esperar \d+ min\.$/);
  assert.equal(espera(libre, CRIS, 'ruido', i + ESPERA_ENVIOS), null);
  assert.match(espera(libre, CRIS, 'mancha', i + ESPERA_TIPO - 1), /esperar/);
  assert.equal(espera(libre, CRIS, 'mancha', i + ESPERA_TIPO), null);
  assert.match(espera(libre, BETO, 'ruido', i + ESPERA_OBJETIVO - 1), /esperar/);
  assert.equal(espera(libre, BETO, 'ruido', i + ESPERA_OBJETIVO), null);
  // El segundo del día, a Cris: el tercero espera a que el primero salga de la ventana (también pasada la medianoche).
  const dos = bien(sabotear(saltar(libre, ESPERA_ENVIOS), ANA, CRIS, 'ruido'));
  assert.match(espera(dos, BETO, 'basura', i + VENTANA - 1), /esperar/);
  assert.equal(espera(dos, BETO, 'basura', i + VENTANA), null);
  // Los minutos son reales: 24 intervalos de 6,25 s son dos y medio.
  assert.equal(espera(libre, CRIS, 'ruido', i), 'Tienes que esperar 3 min.');
});

test('tope de recibidos: dos en una ventana móvil, los mande quien los mande', () => {
  let e = bien(sabotear(calle({ hora: 22 }), ANA, BETO, 'inspeccion'));
  const primero = e.intervalo;
  e = bien(aplicarAccion(saltar(e, 2), { tipo: 'arreglarSabotaje', uid: 1, modo: 'pagar' }, BETO));
  e = bien(sabotear(saltar(e, PROTECCION), CRIS, BETO, 'ruido')); // ya es otro día de juego
  e = bien(aplicarAccion(saltar(e, 2), { tipo: 'arreglarSabotaje', uid: 2, modo: 'pagar' }, BETO));
  e.locales[BETO].sabotajes.protegidoHasta = 0;
  assert.equal(motivoNoSabotear(e, CRIS, BETO, 'moscas', primero + VENTANA - 1), 'Está sobre aviso: prueba más tarde.');
  assert.equal(motivoNoSabotear(e, CRIS, BETO, 'moscas', primero + VENTANA), null);
});

test('sabotear quita la propia protección; un rechazo, no', () => {
  const e = calle();
  e.locales[ANA].sabotajes.protegidoHasta = e.intervalo + 500;
  assert.equal(sabotear(e, ANA, 9).ok, false);
  const r = bien(sabotear(e, ANA, BETO));
  assert.equal(r.locales[ANA].sabotajes.protegidoHasta, e.intervalo);
  assert.equal(motivoNoSabotear(r, CRIS, ANA, 'ruido', r.intervalo), null);
});

test('el historial guarda solo los últimos', () => {
  const e = calle();
  for (let k = 0; k < 20; k++) {
    ponerSabotaje(e, BETO, 'ruido', e.intervalo);
    assert.equal(aplicarEnLocal(e.locales[BETO], { tipo: 'arreglarSabotaje', uid: k + 1, modo: 'pagar' }, { intervalo: e.intervalo }), null);
  }
  assert.equal(e.locales[BETO].sabotajes.recibidos.length, MAX_HISTORIAL_SABOTAJES);
  assert.equal(e.locales[BETO].sabotajes.recibidos.at(-1).uid, 20);
  assert.equal(e.locales[BETO].sabotajes.siguiente, 21);
});

// ---------- Arreglar ----------

test('arreglar: con el minijuego gratis (y más protección si es perfecto) o pagando', () => {
  const e = bien(sabotear(calle(), ANA, BETO));
  const i = e.intervalo;
  const arreglar = (estado, extra) => aplicarAccion(estado, { tipo: 'arreglarSabotaje', uid: 1, ...extra }, BETO);
  assert.equal(arreglar(saltar(e, 3), { modo: 'minijuego', resultado: 'bien' }).error, 'Espera, que aún está fresca.');
  const cuatro = saltar(e, 4);
  assert.equal(arreglar(cuatro, { modo: 'minijuego', resultado: 'genial' }).error, 'El resultado del minijuego no es válido.');
  assert.equal(arreglar(cuatro, { modo: 'magia' }).error, 'Ese arreglo no existe.');
  assert.equal(arreglar(cuatro, { modo: 'pagar', uid: 2 }).error, 'Ese sabotaje ya no está.');
  assert.equal(aplicarAccion(cuatro, { tipo: 'arreglarSabotaje', uid: 1, modo: 'pagar' }, CRIS).error, 'Ese sabotaje ya no está.');
  for (const [resultado, como, proteccion] of [['bien', 'limpio', PROTECCION], ['perfecto', 'perfecto', PROTECCION_PERFECTO]]) {
    const l = bien(arreglar(cuatro, { modo: 'minijuego', resultado })).locales[BETO];
    assert.equal(l.dinero, DINERO, 'ni cuesta ni da dinero');
    assert.equal(l.sabotajes.recibidos.at(-1).como, como);
    assert.equal(l.sabotajes.protegidoHasta, i + 4 + proteccion);
  }
  const pagado = bien(arreglar(e, { modo: 'pagar' }));
  assert.equal(costeArreglo(e.locales[BETO], i), 200);
  assert.equal(pagado.locales[BETO].dinero, DINERO - 200);
  assert.equal(pagado.locales[BETO].sabotajes.recibidos.at(-1).como, 'pagado');
  assert.equal(arreglar(pagado, { modo: 'pagar' }).error, 'Ese sabotaje ya no está.');
  const pobre = copia(e);
  pobre.locales[BETO].dinero = 199;
  assert.equal(arreglar(pobre, { modo: 'pagar' }).error, 'No tienes dinero suficiente.');
  for (const r of pagado.locales[BETO].sabotajes.recibidos) assert.ok(FINALES_SABOTAJE.includes(r.como));
});

// ---------- Efectos ----------

test('efectos: cada uno en lo suyo, y nada si la calle los apaga, el dueño no está o es un bot', () => {
  const e = calle({ bots: 1 });
  const l = e.locales[BETO];
  const i = e.intervalo;
  assert.equal(efectosSabotaje(e, l, i, 'comida'), NEUTRO);
  for (const id of IDS_SABOTAJES) {
    ponerSabotaje(e, BETO, id, i);
    assert.deepEqual(efectosSabotaje(e, l, i, 'cena'), { ...NEUTRO, ...SABOTAJES[id].efecto }, id);
  }
  ponerSabotaje(e, BETO, 'apagon', i);
  assert.equal(efectosSabotaje(e, l, i, 'comida'), NEUTRO, 'de día, unas luces apagadas no se notan');
  ponerSabotaje(e, BETO, 'mancha', i);
  assert.equal(efectosSabotaje({ ...e, barrio: { ...e.barrio, sabotaje: { activo: false, cambio: i } } }, l, i, 'comida'), NEUTRO);
  assert.equal(efectosSabotaje(e, { ...l, presenteHasta: i }, i, 'comida'), NEUTRO);
  assert.equal(efectosSabotaje(e, { ...e.locales[3], sabotajes: l.sabotajes }, i, 'comida'), NEUTRO);
  const analisis = Object.freeze({ plazas: 30, plazasTerraza: 10 });
  assert.equal(analisisConSabotaje(NEUTRO, analisis), analisis);
  assert.equal(analisisConSabotaje({ ...NEUTRO, terraza: 0.5 }, analisis).plazas, 25);
  assert.equal(analisisConSabotaje({ ...NEUTRO, plazas: 0.5 }, analisis).plazas, 15);
});

test('en la simulación se nota en el saboteado, y poco', () => {
  const e = calle({ hora: 8 }); // con hueco: a mediodía un bar está lleno y una pintada no le quita nada
  const fin = e.intervalo + 48;
  const sin = avanzar(e, fin).estado.locales;
  const saboteada = copia(e);
  ponerSabotaje(saboteada, BETO, 'mancha', e.intervalo);
  const con = avanzar(saboteada, fin).estado.locales;
  assert.ok(con[BETO].stats.hoy.clientes < sin[BETO].stats.hoy.clientes);
  assert.ok(con[BETO].stats.hoy.clientes > sin[BETO].stats.hoy.clientes * 0.95);
  const caro = copia(e);
  ponerSabotaje(caro, BETO, 'proveedor', e.intervalo);
  const r = avanzar(caro, e.intervalo + 1).estado.locales;
  const normal = avanzar(e, e.intervalo + 1).estado.locales;
  assert.equal(r[BETO].stats.hoy.ingresos, normal[BETO].stats.hoy.ingresos);
  assert.ok(r[BETO].stats.hoy.gastos > normal[BETO].stats.hoy.gastos);
  assert.deepEqual(r[CRIS], normal[CRIS]);
});

// ---------- Ausencia ----------

test('ausente: se congela, no gasta tiempo, y al volver sigue donde estaba', () => {
  const e = calle();
  for (const l of e.locales) marcarPresencia(l, e.intervalo);
  ponerSabotaje(e, BETO, 'mancha', e.intervalo);
  const justo = avanzarCalle(copia(e), e.intervalo + 200).estado;
  assert.equal(atento(e.locales[BETO], e.intervalo + MARGEN_ATENTO - 1), true);
  assert.equal(atento(e.locales[BETO], e.intervalo + MARGEN_ATENTO), false);
  assert.equal(sabotajeActivo(justo.locales[BETO]), null, 'la mancha dura justo lo que tarda en no estar atento');
  const largo = copia(e);
  largo.locales[BETO].sabotajes.activos[0].queda = 60;
  const lejos = avanzarCalle(copia(largo), e.intervalo + 200).estado;
  assert.equal(sabotajeActivo(lejos.locales[BETO]).queda, 60 - MARGEN_ATENTO);
  marcarPresencia(lejos.locales[BETO], lejos.intervalo);
  const vuelta = avanzarCalle(copia(lejos), lejos.intervalo + 12).estado;
  assert.equal(sabotajeActivo(vuelta.locales[BETO]), null, 'le quedaban 12');
  assert.equal(vuelta.locales[BETO].sabotajes.recibidos.at(-1).fin, lejos.intervalo + 12);
});

test('congelado no hace efecto: ausente con sabotaje o sin él da la misma caja', () => {
  const e = calle();
  for (const l of e.locales) l.presenteHasta = e.intervalo + GRACIA_INTERVALOS - MARGEN_ATENTO; // acaban de dejar de estar atentos
  const con = copia(e);
  ponerSabotaje(con, BETO, 'inspeccion', e.intervalo);
  const a = avanzar(e, e.intervalo + 100).estado.locales;
  const b = avanzar(con, e.intervalo + 100).estado.locales;
  assert.equal(b[BETO].sabotajes.activos[0].queda, con.locales[BETO].sabotajes.activos[0].queda);
  assert.deepEqual(b.map((l) => ({ ...l, sabotajes: null })), a.map((l) => ({ ...l, sabotajes: null })));
});

// ---------- Anonimato y cámara ----------

test('sin cámara, la víctima recibe el mismo JSON lo haya hecho quien lo haya hecho', () => {
  const e = calle({ bots: 2 });
  const vista = (autor) => {
    const r = bien(sabotear(e, autor, BETO));
    const v = JSON.parse(JSON.stringify(vistaPara(r, BETO)));
    for (const l of v.locales) if (!l.bot) l.dinero = 0; // el dinero de cada uno se ve (docs/sabotaje.md, 4.2)
    return v;
  };
  assert.deepEqual(vista(ANA), vista(CRIS));
  assert.ok(!JSON.stringify(vista(ANA)).includes('"de"'));
});

test('con cámara sabe quién ha sido; un tercero, no; y el autor carga con la mala fama', () => {
  const e = calle();
  e.locales[BETO].defensas.videocamara = true;
  const r = bien(sabotear(e, ANA, BETO));
  assert.equal(vistaPara(r, BETO).locales[BETO].sabotajes.activos[0].de, ANA);
  const tercero = vistaPara(r, CRIS);
  assert.equal(tercero.locales[BETO].sabotajes.activos[0].de, undefined);
  assert.deepEqual(tercero.locales[BETO].sabotajes.revanchas, []);
  assert.deepEqual(tercero.locales[ANA].sabotajes.enviados, []);
  assert.deepEqual(vistaPara(r, ANA).locales[ANA].sabotajes.enviados.at(-1).resultado, 'pillado');
  assert.deepEqual(r.locales[BETO].sabotajes.revanchas, [{ contra: ANA, hasta: e.intervalo + DURACION_REVANCHA }]);
  assert.equal(malaFama(r.locales[ANA], e.intervalo), MALA_FAMA_SUMA);
  assert.equal(malaFama(r.locales[ANA], e.intervalo + MALA_FAMA_BAJA * 5), MALA_FAMA_SUMA - 5);
  assert.equal(malaFama(r.locales[ANA], e.intervalo + MALA_FAMA_BAJA * 100), 0);
  assert.ok(factorMalaFama(r, r.locales[ANA], e.intervalo) < 1);
  assert.equal(factorMalaFama(r, r.locales[BETO], e.intervalo), 1);
  // Al acabar, el recibido conserva quién fue.
  const fin = avanzar(r, r.intervalo + 48).estado;
  assert.equal(fin.locales[BETO].sabotajes.recibidos.at(-1).de, ANA);
  assert.equal(vistaPara(fin, CRIS).locales[BETO].sabotajes.recibidos.at(-1).de, undefined);
});

test('revancha: a mitad de precio, sin límite de tamaño, se gasta y no abre otra', () => {
  const e = calle();
  const i = e.intervalo;
  e.locales[ANA].defensas.videocamara = true;
  e.locales[BETO].records = { mejorDiaClientes: 0, mejorDiaIngresos: 4000000 };
  assert.equal(motivoNoSabotear(e, BETO, ANA, 'mancha', i), 'Es un local mucho más pequeño que el tuyo.');
  e.locales[BETO].sabotajes.revanchas = [{ contra: ANA, hasta: i + 1 }];
  assert.equal(motivoNoSabotear(e, BETO, ANA, 'mancha', i), null);
  assert.equal(motivoNoSabotear(e, BETO, ANA, 'mancha', i + 1), 'Es un local mucho más pequeño que el tuyo.', 'caduca');
  const r = bien(sabotear(e, BETO, ANA));
  assert.equal(r.locales[BETO].dinero, DINERO - 25000);
  assert.deepEqual(r.locales[BETO].sabotajes.revanchas, []);
  assert.deepEqual(r.locales[ANA].sabotajes.revanchas, []);
  assert.equal(malaFama(r.locales[BETO], i), MALA_FAMA_SUMA, 'la cámara graba igual');
});

test('la vista de los demás no cuenta la alarma mientras se rearma, y no toca el estado de verdad', () => {
  const e = calle({ bots: 1 });
  const l = e.locales[BETO];
  l.defensas = { videocamara: true, alarma: { lista: e.intervalo + 1 } };
  const antes = copia(l);
  assert.deepEqual(vistaParaVecino(l, e.intervalo).defensas, { videocamara: true });
  assert.deepEqual(vistaParaVecino(l, e.intervalo + 1).defensas, { videocamara: true, alarma: { lista: 0 } });
  assert.deepEqual(l, antes);
  assert.equal(vistaParaVecino(e.locales[3], e.intervalo), e.locales[3], 'los bots, tal cual');
});

test('la simulación da lo mismo con la vista recortada que con el estado entero', () => {
  let e = calle({ bots: 2 });
  e.locales[BETO].defensas = { videocamara: true };
  e = bien(sabotear(e, ANA, BETO));
  const entero = avanzar(e, e.intervalo + 60).estado;
  const recortado = avanzar(copia(vistaPara(e, CRIS)), e.intervalo + 60).estado;
  assert.deepEqual(recortado, copia(vistaPara(entero, CRIS)));
});

// ---------- Defensas ----------

test('comprar defensas: se cobran una vez, valen lo de su categoría y solo donde hay sabotajes', () => {
  const e = calle();
  const comprar = (estado, id) => aplicarAccion(estado, { tipo: 'comprarDefensa', id }, BETO);
  for (const id of IDS_DEFENSAS) {
    const r = bien(comprar(e, id));
    assert.equal(costeDefensa(id, e.locales[BETO]), DEFENSAS[id].precios[0]);
    assert.equal(r.locales[BETO].dinero, DINERO - DEFENSAS[id].precios[0]);
    assert.equal(defensaLista(r.locales[BETO], id, e.intervalo), true);
    assert.equal(comprar(r, id).error, 'Ya la tienes.');
  }
  for (const id of ['foso', 'constructor', undefined, 3]) assert.equal(comprar(e, id).error, 'Esa defensa no existe.');
  const vigilado = bien(comprar(e, 'vigilante'));
  assert.equal(comprar(saltar(vigilado, DURACION_VIGILANTE - 1), 'vigilante').ok, false);
  assert.equal(comprar(saltar(vigilado, DURACION_VIGILANTE), 'vigilante').ok, true, 'cuando se va, se puede contratar otra vez');
  assert.equal(comprar(calle({ sabotajes: false }), 'alarma').error, 'En esta calle no hay sabotajes: no te hace falta.');
  const pobre = copia(e);
  pobre.locales[BETO].dinero = 1;
  assert.equal(comprar(pobre, 'alarma').error, 'No tienes dinero suficiente.');
});

test('alarma: frustra uno (el otro paga), cuenta como recibido, protege y tarda en rearmarse', () => {
  const e = calle();
  e.locales[BETO].defensas.alarma = { lista: e.intervalo };
  const r = bien(sabotear(e, ANA, BETO));
  assert.equal(r.locales[ANA].dinero, DINERO - 1000);
  assert.equal(r.locales[ANA].sabotajes.enviados.at(-1).resultado, 'frustrado');
  assert.equal(sabotajeActivo(r.locales[BETO]), null);
  assert.deepEqual(r.locales[BETO].sabotajes.recibidos, [{ uid: 1, id: 'mancha', intervalo: e.intervalo, fin: e.intervalo, como: 'frustrado' }]);
  assert.equal(r.locales[BETO].sabotajes.protegidoHasta, e.intervalo + PROTECCION);
  assert.equal(defensaLista(r.locales[BETO], 'alarma', e.intervalo + REARME_ALARMA - 1), false);
  assert.equal(defensaLista(r.locales[BETO], 'alarma', e.intervalo + REARME_ALARMA), true);
  const luego = bien(sabotear(saltar(r, PROTECCION), CRIS, BETO, 'ruido'));
  assert.equal(sabotajeActivo(luego.locales[BETO]).id, 'ruido');
});

test('antigrafiti: pintadas y basura, la mitad; el resto igual', () => {
  const l = calle().locales[BETO];
  l.defensas.antigrafiti = true;
  assert.equal(duracionSabotaje(l, 'mancha'), 24);
  assert.equal(duracionSabotaje(l, 'basura'), 12);
  assert.equal(duracionSabotaje(l, 'ruido'), 24);
});

// ---------- Regla de la calle ----------

test('configurarCalle: solo el anfitrión; apagar es inmediato y volver a encender espera', () => {
  const e = calle({ sabotajes: false });
  const poner = (estado, si, quien = ANA) => aplicarAccion(estado, { tipo: 'configurarCalle', sabotajes: si }, quien);
  assert.equal(poner(e, true, BETO).error, 'Solo el anfitrión puede cambiar las reglas de la calle.');
  for (const raro of ['si', 1, null, undefined]) assert.equal(poner(e, raro).error, 'Esa regla no es válida.');
  assert.equal(poner(e, false).error, 'Los sabotajes ya están apagados.');
  let r = bien(poner(e, true));
  assert.deepEqual(r.barrio.sabotaje, { activo: true, cambio: e.intervalo });
  r = bien(sabotear(r, ANA, BETO));
  r = bien(poner(r, false));
  assert.equal(sabotajeActivo(r.locales[BETO]), null);
  assert.equal(r.locales[BETO].sabotajes.recibidos.at(-1).como, 'retirado');
  assert.match(poner(saltar(r, ESPERA_REGLA - 1), true).error, /^Acabas de apagarlos/);
  assert.equal(poner(saltar(r, ESPERA_REGLA), true).ok, true);
});

// ---------- Traspasar ----------

test('al traspasar se conservan esperas y mala fama, se pierde el activo y llega la protección', () => {
  const e = bien(sabotear(calle(), BETO, CRIS));
  const l = e.locales[BETO];
  l.sabotajes.malaFama = { valor: 30, desde: e.intervalo };
  ponerSabotaje(e, BETO, 'ruido', e.intervalo);
  const s = sabotajesAlReabrir(copia(l), e.intervalo + 5);
  assert.deepEqual(s.activos, []);
  assert.equal(s.recibidos.at(-1).como, 'retirado');
  assert.deepEqual(s.enviados, l.sabotajes.enviados);
  assert.deepEqual(s.malaFama, l.sabotajes.malaFama);
  assert.equal(s.siguiente, l.sabotajes.siguiente);
  assert.equal(s.protegidoHasta, e.intervalo + 5 + PROTECCION_TRASPASO);
});

test('subir de categoría con la acción de verdad: las defensas se quedan en el local viejo', () => {
  const e = desbloquearTodo(irALocal(calle(), { categoria: 0, todoConstruido: true })); // con las misiones cumplidas
  const l = e.locales[ANA];
  l.dinero = 1e9;
  l.defensas = { videocamara: true };
  l.sabotajes.enviados = [{ id: 'mancha', a: BETO, intervalo: e.intervalo - 1, coste: 1000, resultado: 'hecho' }];
  const r = bien(aplicarAccion(e, { tipo: 'subirCategoria' }, ANA));
  assert.equal(r.locales[ANA].categoria, 1);
  assert.deepEqual(r.locales[ANA].defensas, {});
  assert.deepEqual(r.locales[ANA].sabotajes.enviados, l.sabotajes.enviados);
  assert.equal(r.locales[ANA].sabotajes.protegidoHasta, e.intervalo + PROTECCION_TRASPASO);
});

// ---------- Migración ----------

test('migración v12 → v13: sabotajes vacíos y apagados, nada más cambia, y repetirla no hace nada', () => {
  assert.ok(VERSION_ESTADO >= 13); // las migraciones siguientes (v14: comercio) no tocan los sabotajes
  const e = crearEstado({ semilla: 5, nombre: 'Casa Ana', ahoraMs: T0, bots: 3 });
  const v12 = avanzar(e, e.intervalo + 400).estado;
  v12.version = 12;
  delete v12.barrio.sabotaje;
  for (const l of v12.locales) { delete l.sabotajes; delete l.defensas; }
  const antes = copia(v12);
  const m = migrarEstado(12, v12);
  assert.deepEqual(v12, antes, 'no muta la entrada');
  assert.equal(m.version, VERSION_ESTADO);
  assert.deepEqual(m.barrio.sabotaje, { activo: false, cambio: null });
  assert.deepEqual(m.locales[0].sabotajes, sabotajesVacios());
  assert.deepEqual(m.locales[0].defensas, {});
  for (const b of m.locales.slice(1)) { assert.equal(b.sabotajes, undefined); assert.equal(b.defensas, undefined); }
  const sin = copia(m);
  delete sin.barrio.sabotaje;
  for (const l of sin.locales) { delete l.sabotajes; delete l.defensas; }
  assert.deepEqual({ ...sin, version: 12 }, antes);
  assert.deepEqual(migrarEstado(12, copia(m)), m);
  // Una web antigua guarda como v12 una calle que ya era v13: no se pierde lo que traiga.
  const viva = bien(sabotear(calle(), ANA, BETO));
  assert.deepEqual(migrarEstado(12, { ...copia(viva), version: 12 }), viva);
  assert.equal(migrarEstado(VERSION_ESTADO + 1, copia(m)), null);
});

// ---------- Determinismo ----------

test('sin sabotajes, el resultado es el mismo con la calle encendida, apagada o sin los campos', () => {
  const quitar = (e) => {
    const c = copia(e);
    delete c.barrio.sabotaje;
    for (const l of c.locales) { delete l.sabotajes; delete l.defensas; }
    return c;
  };
  const si = calle({ bots: 3 });
  const no = calle({ bots: 3, sabotajes: false });
  const nada = quitar(si);
  const fin = si.intervalo + 600;
  const esperado = quitar(avanzar(nada, fin).estado);
  assert.deepEqual(quitar(avanzar(si, fin).estado), esperado);
  assert.deepEqual(quitar(avanzar(no, fin).estado), esperado);
});

test('con sabotajes, dos tramos dan lo mismo que uno, con cortes en medio de uno y de una ausencia', () => {
  let e = calle({ bots: 2 });
  for (const l of e.locales) if (!l.bot) marcarPresencia(l, e.intervalo);
  e.locales[CRIS].defensas.videocamara = true;
  e = bien(sabotear(e, ANA, BETO));
  e = bien(sabotear(e, BETO, CRIS, 'ruido'));
  const entero = avanzarCalle(copia(e), e.intervalo + 300).estado;
  let partes = copia(e);
  for (const corte of [1, 23, 24, 47, 48, 49, 150, 300]) partes = avanzarCalle(partes, e.intervalo + corte).estado;
  assert.deepEqual(partes, entero);
});

test('los vecinos automáticos ni sabotean ni reciben, ni llevan los campos', () => {
  const e = avanzar(calle({ bots: 3 }), calle().intervalo + 1500).estado;
  for (const l of e.locales.filter((x) => x.bot)) {
    assert.equal(l.sabotajes, undefined);
    assert.equal(l.defensas, undefined);
  }
  assert.ok(!e.registro.some((x) => x.tipo.startsWith('sabotaje')));
  const bot = e.locales.findIndex((l) => l.bot);
  assert.equal(motivoNoSabotear(e, bot, ANA, 'mancha', e.intervalo), 'Solo se puede gastar una broma a otro jugador.');
  assert.equal(motivoNoSabotear(e, ANA, bot, 'mancha', e.intervalo), 'Solo se puede gastar una broma a otro jugador.');
});

// ---------- Servidor ----------

/** Calle en línea con Ana (anfitriona), Beto y Cris, ya sin la protección de llegada y con dinero. */
async function calleEnLinea({ sabotajes = true, camara = false } = {}) {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1, sabotajes }, T0, 77);
  const indices = { ana: 0 };
  for (const u of ['beto', 'cris']) {
    indices[u] = (await atender(almacen, u, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: `Bar ${u}` }, T0)).calle.indice;
  }
  const reloj = { ahora: T0 + (PROTECCION_LLEGADA + 1) * MS_POR_INTERVALO };
  const id = c.calle.id;
  const guardado = almacen.calles.get(id).estado; // el almacén en memoria deja tocarlo: prepara el dinero y la cámara
  for (const l of guardado.locales) if (!l.bot) l.dinero = DINERO;
  if (camara) guardado.locales[indices.beto].defensas.videocamara = true;
  const ahora = () => intervaloDesdeMs(reloj.ahora);
  const sync = (u, ...acciones) => atender(almacen, u, {
    op: 'sincronizar', calle: id, presente: true,
    acciones: acciones.map((a) => (a.accion ? a : { intervalo: ahora(), accion: a })),
  }, reloj.ahora);
  for (const u of ['ana', 'beto', 'cris']) await sync(u); // todos atentos
  return { almacen, id, indices, reloj, sync, ahora, estado: async () => (await almacen.leerEstado(id)).estado };
}

test('servidor: el sabotaje cobra a uno y llega al otro, y el navegador que lo lanza predice lo mismo', async () => {
  const c = await calleEnLinea();
  const { beto, cris } = c.indices;
  const vistaAna = (await c.sync('ana')).estado;
  const accion = { tipo: 'sabotear', objetivo: beto, sabotaje: 'mancha' };
  const predicho = bien(aplicarAccion(vistaAna, accion, ANA));
  const r = await c.sync('ana', accion);
  assert.deepEqual(r.rechazadas, []);
  assert.deepEqual(r.estado.locales, copia(predicho.locales));
  const suya = (await c.sync('beto')).estado;
  assert.equal(suya.locales[beto].sabotajes.activos[0].id, 'mancha');
  assert.ok(!JSON.stringify(suya).includes('"de"'));
  assert.deepEqual(suya.locales[ANA].sabotajes.enviados, []);
  // La noticia es de quien lo recibe y no dice de quién viene.
  const noticia = (await c.estado()).registro.at(-1);
  assert.deepEqual({ ...noticia, intervalo: 0 }, { intervalo: 0, local: beto, tipo: 'sabotaje', id: 'mancha' });
  // Lo guardado sí sabe quién fue (para sus esperas), y la víctima lo arregla.
  assert.equal((await c.estado()).locales[ANA].sabotajes.enviados.length, 1);
  c.reloj.ahora += 4 * MS_POR_INTERVALO;
  const arreglo = await c.sync('beto', { tipo: 'arreglarSabotaje', uid: 1, modo: 'minijuego', resultado: 'perfecto' });
  assert.deepEqual(arreglo.rechazadas, []);
  assert.deepEqual(arreglo.estado.locales[beto].sabotajes.activos, []);
  assert.equal((await c.sync('cris')).estado.locales[cris].sabotajes.activos.length, 0);
});

test('servidor: con cámara, solo la víctima lee quién ha sido', async () => {
  const c = await calleEnLinea({ camara: true });
  const { beto, cris } = c.indices;
  await c.sync('cris', { tipo: 'sabotear', objetivo: beto, sabotaje: 'ruido' });
  assert.equal((await c.sync('beto')).estado.locales[beto].sabotajes.activos[0].de, cris);
  assert.ok(!JSON.stringify((await c.sync('ana')).estado).includes('"de"'));
  assert.ok(!JSON.stringify((await c.sync('cris')).estado).includes('"de"'));
});

test('servidor: rechaza lo que no vale y no cobra', async () => {
  const c = await calleEnLinea();
  const { beto } = c.indices;
  const broma = { tipo: 'sabotear', objetivo: beto, sabotaje: 'mancha' };
  const tarde = await c.sync('ana', { intervalo: c.ahora() - MAX_RETRASO - 1, accion: broma });
  assert.deepEqual(tarde.rechazadas.map((x) => x.motivo), ['La broma ha llegado tarde: inténtalo otra vez.']);
  // Lo que invente el navegador en la acción no cuenta: el coste sale del catálogo.
  const inventado = await c.sync('ana', { ...broma, coste: 0, dura: 9999, de: 2 });
  assert.deepEqual(inventado.rechazadas, []);
  const e = await c.estado();
  const { coste } = e.locales[ANA].sabotajes.enviados[0];
  assert.ok(coste >= 1000);
  assert.equal(e.locales[ANA].dinero, tarde.estado.locales[ANA].dinero - coste);
  assert.ok(sabotajeActivo(e.locales[beto]).queda <= SABOTAJES.mancha.dura);
  assert.equal(sabotajeActivo(e.locales[beto]).de, undefined);
  // Dos a la vez: el segundo llega cuando ya hay uno y no paga.
  const dinero = e.locales[c.indices.cris].dinero;
  const segundo = await c.sync('cris', broma);
  assert.deepEqual(segundo.rechazadas.map((x) => x.motivo), ['Ya tiene bastante con lo que tiene.']);
  assert.equal(segundo.estado.locales[c.indices.cris].dinero, dinero);
  // Regla de la calle: solo Ana.
  assert.match((await c.sync('beto', { tipo: 'configurarCalle', sabotajes: false })).rechazadas[0].motivo, /anfitrión/);
  assert.deepEqual((await c.sync('ana', { tipo: 'configurarCalle', sabotajes: false })).rechazadas, []);
  assert.equal((await c.estado()).registro.at(-1).tipo, 'regla_sabotajes');
});

test('servidor: a quien no está no se le sabotea', async () => {
  const c = await calleEnLinea();
  c.reloj.ahora += (MARGEN_ATENTO + 1) * MS_POR_INTERVALO; // solo Ana sigue
  const r = await c.sync('ana', { tipo: 'sabotear', objetivo: c.indices.beto, sabotaje: 'mancha' });
  assert.deepEqual(r.rechazadas.map((x) => x.motivo), ['Ahora no está: sería jugar sucio.']);
});

test('servidor: calles nuevas apagadas si no se dice otra cosa, y quien llega viene protegido', async () => {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'A' }, T0, 7);
  assert.deepEqual(c.estado.barrio.sabotaje, { activo: false, cambio: null });
  await assert.rejects(atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Otra', nombreLocal: 'A', sabotajes: 'si' }, T0, 8), { estadoHttp: 400 });
  const u = await atender(almacen, 'beto', { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'B' }, T0);
  const mio = u.estado.locales[u.calle.indice];
  assert.equal(mio.sabotajes.protegidoHasta, u.estado.intervalo + PROTECCION_LLEGADA);
  assert.deepEqual(mio.defensas, {});
});

test('servidor: una calle guardada en v12 se migra al sincronizar y sigue como si nada', async () => {
  const c = await calleEnLinea({ sabotajes: false });
  const viejo = c.almacen.calles.get(c.id);
  viejo.estado.version = 12;
  delete viejo.estado.barrio.sabotaje;
  for (const l of viejo.estado.locales) { delete l.sabotajes; delete l.defensas; }
  const r = await c.sync('ana', { tipo: 'configurarCalle', sabotajes: true });
  assert.deepEqual(r.rechazadas, []);
  assert.equal(r.estado.version, VERSION_ESTADO);
  assert.equal(r.estado.barrio.sabotaje.activo, true);
  assert.equal(r.estado.locales[c.indices.beto].sabotajes.siguiente, 1);
});

test('procesar: la acción cae en el estado de esa vuelta, también tras avanzar el reloj entre dos', () => {
  const e = calle();
  const i = e.intervalo;
  const r = procesar(e, ANA, [
    { intervalo: i + 1, accion: { tipo: 'sabotear', objetivo: BETO, sabotaje: 'ruido' } },
    { intervalo: i + 2, accion: { tipo: 'fijarPrecio', plato: 'no_existe', precio: 1 } },
  ], i + 3);
  assert.equal(r.rechazadas.length, 1);
  assert.equal(sabotajeActivo(r.estado.locales[BETO]).queda, SABOTAJES.ruido.dura - 2);
  assert.equal(r.estado.locales[ANA].sabotajes.enviados.length, 1);
});

// ---------- Web nueva con el servidor viejo ----------

test('servidor sin actualizar: la calle se migra para jugar y lo desconocido se explica', async () => {
  const v12 = copia(calle({ sabotajes: false }));
  v12.version = 12;
  delete v12.barrio.sabotaje;
  for (const l of v12.locales) { delete l.sabotajes; delete l.defensas; }
  const llamar = async (p) => ({
    ok: true, estado: copia(v12), noProcesadas: [], rechazadas: p.acciones.map((_, n) => ({ n, motivo: 'Acción desconocida.' })),
  });
  const guardado = new Map();
  const partida = crearPartidaEnLinea({
    calle: { id: 'c1', codigo: 'ABCDEF', indice: 0 }, llamar,
    almacen: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)) },
  });
  assert.equal(partida.info().servidorAntiguo, false, 'hasta que responda no se sabe');
  partida.anotar(v12.intervalo, { tipo: 'configurarCalle', sabotajes: true });
  const r = await partida.sincronizar();
  assert.equal(r.ok, true);
  assert.equal(r.estado.version, VERSION_ESTADO);
  assert.deepEqual(r.estado.locales[0].sabotajes, sabotajesVacios());
  assert.deepEqual(r.rechazadas.map((x) => x.motivo), [AVISO_SERVIDOR_ANTIGUO]);
  assert.equal(partida.info().versionServidor, 12);
  assert.equal(partida.info().servidorAntiguo, true);
});

// ---------- Modo desarrollador ----------

test('modo desarrollador: recibir cualquiera sin reglas, poner defensas y mala fama', () => {
  const e = crearEstado({ semilla: 3, nombre: 'Pruebas', ahoraMs: T0, bots: 2 });
  for (const id of IDS_SABOTAJES) {
    const r = forzarSabotaje(e, id, { conCamara: true });
    assert.deepEqual([sabotajeActivo(r.locales[0]).id, sabotajeActivo(r.locales[0]).de], [id, 1]);
    assert.equal(sabotajeActivo(avanzar(r, r.intervalo + 48).estado.locales[0]), null, `${id} caduca`);
  }
  assert.equal(sabotajeActivo(e.locales[0]), null, 'no muta la entrada');
  assert.throws(() => forzarSabotaje(e, 'bomba'));
  const con = alternarDefensa(e, 'alarma');
  assert.equal(defensaLista(con.locales[0], 'alarma', con.intervalo), true);
  assert.deepEqual(alternarDefensa(con, 'alarma').locales[0].defensas, {});
  assert.equal(malaFama(fijarMalaFama(e, 60).locales[0], e.intervalo), 60);
  assert.throws(() => fijarMalaFama(e, 101));
});
