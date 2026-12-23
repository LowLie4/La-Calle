// La puerta de entrada al comercio (docs/comercio.md, 7 y 14): adónde lleva el prestigio, cuándo se elige línea, qué se
// conserva y qué se convierte al cambiar, partidas anteriores, buen vecino, novedades y servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { aplicarAccion, inversionBase } from '../js/sim/acciones.js';
import { crearLocal, dineroInicial, FAMA_INICIAL } from '../js/sim/local.js';
import {
  destinoPrestigio, estrellasPorPrestigio, lineaCompletada, motivoNoElegirLinea, motivoNoPrestigiar, puedeElegirLinea,
  textoCambioDeLinea,
} from '../js/sim/prestigio.js';
import {
  ESCALA_INGRESOS, ESCALA_INGRESOS_COMERCIO, MEJORAS_PRESTIGIO, textosMejoraPrestigio,
} from '../js/sim/datos/prestigio.js';
import { sonAliados } from '../js/sim/vecinos.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO } from '../js/sim/tiempo.js';
import { terminarLinea } from '../js/dev/herramientas.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const nuevo = (opciones = {}) => crearEstado({ semilla: 9, nombre: 'Marta', ahoraMs: T0, ...opciones });
const prestigiar = (e, accion = {}) => aplicarAccion(e, { tipo: 'prestigiar', ...accion });
const SIN_ELEGIR = 'Todavía no puedes elegir: tu próximo negocio será una tienda de barrio.';
const NO_EXISTE = 'Esa línea de negocio no existe.';

/** Partidas a punto de prestigiar: el primer lujo, otro lujo con el comercio ya hecho y un supermercado. */
const primerLujo = (opciones) => terminarLinea(nuevo(opciones));
const otroLujo = () => terminarLinea(nuevo(), { yaComercio: true });
const supermercado = () => terminarLinea(nuevo(), { linea: 'comercio' });

// ---------- Destino y elección ----------

test('la primera vez se va siempre a la tienda de barrio, y no se puede pedir ninguna línea', () => {
  const e = primerLujo();
  const l = e.locales[0];
  assert.equal(motivoNoPrestigiar(l), null);
  assert.equal(puedeElegirLinea(l), false);
  for (const elegida of [undefined, null, 'restaurante', 'comercio', 'x']) {
    assert.deepEqual(destinoPrestigio(l, elegida), { linea: 'comercio', categoria: 0 }, String(elegida));
  }
  for (const linea of ['restaurante', 'comercio']) assert.equal(prestigiar(e, { linea }).error, SIN_ELEGIR, linea);
  const s = prestigiar(e).estado.locales[0];
  assert.equal(s.linea, 'comercio');
  assert.equal(s.categoria, 0);
});

test('terminado el comercio se elige línea; sin elegir, la otra', () => {
  for (const [e, porDefecto] of [[otroLujo(), 'comercio'], [supermercado(), 'restaurante']]) {
    assert.equal(puedeElegirLinea(e.locales[0]), true);
    assert.deepEqual(destinoPrestigio(e.locales[0]), { linea: porDefecto, categoria: 0 });
    assert.equal(prestigiar(e).estado.locales[0].linea, porDefecto);
    for (const linea of ['restaurante', 'comercio']) {
      const r = prestigiar(e, { linea });
      assert.equal(r.ok, true, r.error);
      assert.equal(r.estado.locales[0].linea, linea);
      assert.equal(r.estado.locales[0].categoria, 0);
    }
  }
});

test('una línea que no existe se rechaza siempre, sin tocar la partida', () => {
  for (const e of [primerLujo(), otroLujo(), supermercado()]) {
    const copia = structuredClone(e);
    for (const linea of ['floristeria', '', null, 7, {}, 'constructor', '__proto__']) {
      assert.equal(motivoNoElegirLinea(e.locales[0], linea), NO_EXISTE);
      assert.equal(prestigiar(e, { linea }).error, NO_EXISTE, String(linea));
    }
    assert.deepEqual(e, copia);
  }
  // Sin las misiones cumplidas, manda ese motivo, se pida la línea que se pida.
  assert.match(prestigiar(nuevo(), { linea: 'comercio' }).error, /cuando cumplas las misiones del restaurante de lujo/);
});

test('línea completada: la cierra un local con estrellas; traspasar no cuenta y sin `linea` es un restaurante', () => {
  const l = crearLocal('X');
  assert.equal(lineaCompletada(l, 'restaurante'), false);
  l.historial = [{ categoria: 0 }, { linea: 'comercio', categoria: 0 }];
  assert.equal(lineaCompletada(l, 'restaurante'), false);
  assert.equal(lineaCompletada(l, 'comercio'), false, 'un traspaso no termina la línea');
  l.historial.push({ categoria: 4, estrellas: 8 });
  assert.equal(lineaCompletada(l, 'restaurante'), true);
  assert.equal(lineaCompletada(l, 'comercio'), false);
  l.historial.push({ linea: 'comercio', categoria: 3, estrellas: 9 });
  assert.equal(lineaCompletada(l, 'comercio'), true);
  assert.equal(lineaCompletada(supermercado().locales[0], 'comercio'), true, 'también el local de ahora, si ya puede prestigiar');
});

test('quien ya prestigió con la 0.21 pasa al comercio al terminar su vuelta de restaurante', () => {
  const e = primerLujo();
  const l = e.locales[0];
  l.historial = [{ categoria: 4, clientes: 1, ingresos: 2, invertido: 3, estrellas: 9 }]; // como se guardaba entonces
  l.prestigio = { estrellas: 0, total: 9, vueltas: 1, mejoras: { propinas: 1 } };
  assert.equal(prestigiar(e, { linea: 'restaurante' }).error, SIN_ELEGIR);
  const s = prestigiar(e).estado.locales[0];
  assert.equal(s.linea, 'comercio');
  assert.equal(s.prestigio.vueltas, 2);
  assert.equal(s.prestigio.mejoras.propinas, 1);
});

// ---------- Qué se conserva, qué se pierde y qué se convierte ----------

test('del restaurante a la tienda: se pierde el local y se conserva lo de la persona', () => {
  const e = primerLujo();
  const l = e.locales[0];
  l.estilo = 'moderno';
  l.apariencia.paredes = 'salvia';
  l.apariencia.uniformeSala = 'azul';
  l.apariencia.uniformeCocina = 'verde';
  l.racha = { dias: 4, ultimoDia: 6 };
  l.minijuegos = { dia: 7, hechos: 2, ultimo: 123 };
  l.presenteHasta = 999;
  l.abiertoHasta = 1999;
  l.netoAusente = 55;
  l.prestigio = { estrellas: 2, total: 5, vueltas: 1, mejoras: { propinas: 1 } };
  const ganadas = estrellasPorPrestigio(l).total;
  const s = prestigiar(e, { estilo: 'japones' }).estado.locales[0];
  const tienda = crearLocal('x', 0, 'comercio');
  // Lo del local, como en una tienda recién abierta.
  for (const k of ['plano', 'platos', 'niveles', 'almacen', 'records', 'existencias']) assert.deepEqual(s[k], tienda[k], k);
  assert.equal(s.dinero, dineroInicial(0, 'comercio'));
  assert.equal(s.fama, FAMA_INICIAL);
  assert.equal(s.stats.clientesTotales, 0);
  assert.equal(s.stats.ingresosTotales, 0);
  // Lo de la persona. Los uniformes son los mismos campos: el de sala lo lleva el cajero y el de cocina, el reponedor.
  assert.equal(s.nombre, 'Marta');
  assert.equal(s.estilo, 'japones');
  assert.deepEqual(s.apariencia, l.apariencia);
  assert.deepEqual(s.racha, l.racha);
  assert.deepEqual(s.minijuegos, l.minijuegos);
  assert.deepEqual([s.presenteHasta, s.abiertoHasta, s.netoAusente], [999, 1999, 55]);
  assert.deepEqual(s.prestigio, { estrellas: 2 + ganadas, total: 5 + ganadas, vueltas: 2, mejoras: { propinas: 1 } });
  assert.equal(prestigiar(e).estado.version, VERSION_ESTADO, 'sin versión nueva del estado');
});

/** Una diaria con un plato sin hacer, un plato ya hecho y una de ingresos. */
const diariaDePlatos = (plato) => ({
  dia: 7,
  misiones: [
    { id: 'd0', nivel: 'facil', tipo: 'platosDia', plato, objetivo: 20, hecha: false, cobrada: false },
    { id: 'd1', nivel: 'media', tipo: 'platosDia', plato, objetivo: 30, hecha: true, cobrada: false },
    { id: 'd2', nivel: 'dificil', tipo: 'ingresosDia', objetivo: 999, hecha: false, cobrada: false },
  ],
  cuenta: { clientes: 3, ingresos: 5, sumaValoraciones: 9, platos: { [plato]: 4 } },
  bonus: false,
});

test('las diarias de platos sin hacer pasan a ser de clientes; lo hecho y lo demás se quedan', () => {
  for (const [e, plato, porNivel] of [[primerLujo(), 'cafe', 40], [supermercado(), 'pasta_arroz', 40]]) {
    const l = e.locales[0];
    l.diaria = diariaDePlatos(plato);
    l.stats.hoy.platos = { [plato]: 4 };
    const s = prestigiar(e).estado.locales[0];
    assert.notEqual(s.linea, l.linea);
    const [d0, d1, d2] = s.diaria.misiones;
    assert.deepEqual(d0, { id: 'd0', nivel: 'facil', tipo: 'clientesDia', objetivo: porNivel, hecha: false, cobrada: false });
    assert.deepEqual(d1, l.diaria.misiones[1]);
    assert.deepEqual(d2, l.diaria.misiones[2]);
    assert.deepEqual(s.diaria.cuenta, { clientes: 3, ingresos: 5, sumaValoraciones: 9, platos: {} });
    assert.deepEqual(s.stats.hoy.platos, {});
  }
});

test('otra vuelta en la misma línea no toca las diarias', () => {
  const e = otroLujo();
  e.locales[0].diaria = diariaDePlatos('cafe');
  assert.deepEqual(prestigiar(e, { linea: 'restaurante' }).estado.locales[0].diaria, e.locales[0].diaria);
});

test('el historial apunta la línea solo si no es de restaurante', () => {
  const lujo = primerLujo();
  const l = lujo.locales[0];
  assert.deepEqual(prestigiar(lujo).estado.locales[0].historial.at(-1), {
    categoria: 4, clientes: Math.floor(l.stats.clientesTotales), ingresos: l.stats.ingresosTotales, invertido: inversionBase(l),
    estrellas: estrellasPorPrestigio(l).total,
  });
  const fin = prestigiar(supermercado()).estado.locales[0].historial.at(-1);
  assert.equal(fin.linea, 'comercio');
  assert.equal(fin.categoria, 3);
  assert.ok(fin.estrellas > 0);
});

test('cada línea da estrellas con su propia escala, y su última categoría es la que cuenta', () => {
  const con = (e, ingresos) => { e.locales[0].stats.ingresosTotales = ingresos; return estrellasPorPrestigio(e.locales[0]).raiz; };
  assert.equal(con(primerLujo(), ESCALA_INGRESOS * 16), 4);
  assert.equal(con(supermercado(), ESCALA_INGRESOS_COMERCIO * 16), 4);
  const tienda = crearLocal('X', 2, 'comercio');
  assert.match(motivoNoPrestigiar(tienda), /misiones del supermercado/);
});

test('la carrera entera, restaurante → comercio → restaurante, sigue jugándose', () => {
  let e = prestigiar(primerLujo({ bots: 2 })).estado;
  e = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  assert.ok(e.locales[0].stats.clientesTotales > 0, 'la tienda atiende');
  e = prestigiar(terminarLinea(e, { linea: 'comercio' }), { linea: 'restaurante' }).estado;
  e = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  const l = e.locales[0];
  assert.equal(l.linea, 'restaurante');
  assert.ok(l.stats.clientesTotales > 0, 'el bar atiende');
  assert.ok(Number.isInteger(l.dinero));
  assert.equal(l.prestigio.vueltas, 2);
  assert.equal(puedeElegirLinea(l), true, 'ya terminó el comercio una vez');
});

// ---------- Textos ----------

test('la novedad dice qué se cierra y qué se abre; una vuelta más en la misma línea, no', () => {
  const r = { tipo: 'prestigio', nivel: 1 };
  assert.equal(textoCambioDeLinea('Marta', { ...r, id: 'comercio', de: 'restaurante' }), 'Marta cierra su restaurante de lujo y abre una tienda de barrio 🏪.');
  assert.match(textoCambioDeLinea('Marta', { ...r, id: 'restaurante', de: 'comercio' }), /^Marta cierra su supermercado y abre un bar de barrio/);
  for (const raro of [{ ...r, id: 'restaurante' }, { ...r }, { ...r, id: 'x', de: 'y' }, undefined]) assert.equal(textoCambioDeLinea('Marta', raro), null);
});

test('las mejoras de prestigio tienen textos de comercio donde hace falta', () => {
  for (const id of Object.keys(MEJORAS_PRESTIGIO)) {
    assert.ok(textosMejoraPrestigio(id, 'restaurante').nombre, id);
    assert.doesNotMatch(JSON.stringify(textosMejoraPrestigio(id, 'comercio')), /plato|receta|propina|lentejas/i, id);
  }
});

// ---------- Servidor ----------

test('el servidor acepta y rechaza igual que el navegador, cierra la alianza y lo cuenta en la calle', async () => {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Marta', bots: 1, sabotajes: true }, T0, 4321);
  const id = c.calle.id;
  const unirse = async (u) => (await atender(almacen, u, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: `Bar ${u}` }, T0)).calle.indice;
  const luis = await unirse('luis');
  const eva = await unirse('eva');
  const { estado } = almacen.calles.get(id);
  estado.locales[0] = terminarLinea(estado).locales[0];
  const t = estado.intervalo;
  estado.barrio.alianzas = [{ a: 0, b: luis, desde: t, fin: null }];
  estado.locales[eva].vecindad = { propuesta: { a: 0, intervalo: t } };
  assert.equal(sonAliados(estado, 0, luis, t), true);

  const plan = [
    [{ tipo: 'prestigiar', linea: 'restaurante' }, SIN_ELEGIR],
    [{ tipo: 'prestigiar', linea: 'comercio' }, SIN_ELEGIR],
    [{ tipo: 'prestigiar', linea: 'x' }, NO_EXISTE],
    [{ tipo: 'prestigiar', estilo: 'rustico' }, null],
    [{ tipo: 'prestigiar' }, 'Podrás abrir un nuevo negocio cuando cumplas las misiones del supermercado.'],
    [{ tipo: 'recomendar', objetivo: luis }, 'Solo se puede con otro jugador.'],
    [{ tipo: 'alianza', paso: 'proponer', objetivo: luis }, 'Solo se puede con otro jugador.'],
  ].map(([accion, motivo], k) => ({ intervalo: t + 1 + k, accion, motivo }));
  let cliente = structuredClone(estado);
  for (const { intervalo, accion, motivo } of plan) {
    cliente = avanzar(cliente, intervalo).estado;
    const r = aplicarAccion(cliente, accion, 0);
    assert.equal(r.ok ? null : r.error, motivo, JSON.stringify(accion));
    if (r.ok) cliente = r.estado;
  }
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: plan.map(({ intervalo, accion }) => ({ intervalo, accion })) }, T0 + 20 * MS_POR_INTERVALO);
  assert.deepEqual(s.rechazadas, plan.flatMap(({ motivo }, n) => (motivo ? [{ n, motivo }] : [])));
  const l = s.estado.locales[0];
  assert.equal(l.linea, 'comercio');
  assert.equal(l.estilo, 'rustico');
  assert.deepEqual(l.historial, cliente.locales[0].historial);
  assert.deepEqual(l.prestigio, cliente.locales[0].prestigio);
  // Buen vecino: Luis queda libre para otra alianza y Eva, sin una propuesta que ya nadie puede aceptar.
  assert.deepEqual(s.estado.barrio.alianzas, []);
  assert.equal(s.estado.locales[eva].vecindad.propuesta, undefined);
  // La novedad, con la línea nueva y la que deja (para el icono y el texto).
  const noticia = s.estado.registro.find((r) => r.tipo === 'prestigio');
  assert.deepEqual([noticia.local, noticia.id, noticia.de, noticia.nivel], [0, 'comercio', 'restaurante', 1]);
  // Y los demás siguen en su restaurante.
  assert.equal(s.estado.locales[luis].linea, 'restaurante');
});
