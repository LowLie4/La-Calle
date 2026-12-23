// Vecinos comerciantes, fase C6a (js/sim/bots.js, js/sim/botsComercio.js y docs/comercio.md, secciones 6.2 y 15): cuándo cierra
// un vecino su restaurante para abrir una tienda, qué compra después, hasta dónde invierte y que el servidor hace lo mismo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, statsIniciales } from '../js/sim/estado.js';
import { crearLocal, precioReferencia } from '../js/sim/local.js';
import { aplicarEnLocal, inversionBase, inversionCarrera } from '../js/sim/acciones.js';
import {
  aprendizDeTendero, decidirBot, pasarAlComercio, precioBot, techoBots, turnoBots, BOTS_COMERCIANTES, PERIODO_BOTS, TECHO_MARGEN,
} from '../js/sim/bots.js';
import { datosNegocio, idNegocio } from '../js/sim/datos/negocios.js';
import { LINEA_COMERCIO, LINEA_RESTAURANTE } from '../js/sim/datos/prestigio.js';
import { ESTRATEGIAS, IDS_ESTRATEGIAS, NOMBRES_BOTS } from '../js/sim/datos/bots.js';
import { ESTRATEGIAS_COMERCIO, IDS_ESTRATEGIAS_COMERCIO, NOMBRES_BOTS_COMERCIO } from '../js/sim/datos/comercio/bots.js';
import { IDS_MEJORAS_COMERCIO } from '../js/sim/datos/comercio/mejoras.js';
import { IDS_OBJETOS_COMERCIO } from '../js/sim/datos/comercio/objetos.js';
import { IDS_PRODUCTOS, IDS_SECCIONES, PRODUCTOS } from '../js/sim/datos/comercio/productos.js';
import { IDS_PLATOS } from '../js/sim/datos/platos.js';
import { OBJETOS } from '../js/sim/datos/objetos.js';
import { analizarPlano, comprobarColocacion } from '../js/sim/plano.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO, intervaloDesdeMs } from '../js/sim/tiempo.js';
import { textoNovedad } from '../js/ui/paneles.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';

const copia = (x) => structuredClone(x);
const esTienda = (l) => idNegocio(l) === LINEA_COMERCIO;
const tenderos = (e) => e.locales.flatMap((l, k) => (l.bot && esTienda(l) ? [k] : []));
const calle = (opciones = {}) => crearEstado({ semilla: 1, nombre: 'Tienda', ahoraMs: EPOCA_MS, bots: 5, linea: LINEA_COMERCIO, ...opciones });
const alCabo = (e, intervalos) => avanzar(e, e.intervalo + intervalos).estado;
/** Convierte el local de una persona en una tienda recién abierta (a mano). */
function ponerTienda(e, indice) {
  const viejo = e.locales[indice];
  const l = crearLocal(viejo.nombre, 0, LINEA_COMERCIO);
  for (const k of ['prestigio', 'racha', 'sabotajes', 'defensas', 'abiertoHasta', 'presenteHasta']) if (viejo[k] !== undefined) l[k] = viejo[k];
  l.stats = statsIniciales(e.intervalo);
  e.locales[indice] = l;
}

// ---------- Cuándo ----------

test('sin personas en el comercio, ningún vecino cambia de línea', () => {
  const e = alCabo(calle({ linea: LINEA_RESTAURANTE }), 3 * INTERVALOS_POR_DIA);
  assert.equal(aprendizDeTendero(e), null);
  assert.ok(e.locales.every((l) => !esTienda(l)));
  assert.ok(e.registro.every((r) => r.tipo !== 'linea' && r.nombre === undefined));
});

test('con una persona en el comercio, le siguen dos vecinos en un par de horas de juego y ninguno más', () => {
  const e0 = calle();
  assert.equal(tenderos(e0).length, 0, 'una calle nueva empieza con restaurantes');
  const e = alCabo(e0, 2 * PERIODO_BOTS); // cada uno, en su turno
  assert.equal(BOTS_COMERCIANTES, 2);
  assert.equal(tenderos(e).length, 2);
  assert.equal(aprendizDeTendero(e), null);
  const despues = avanzar(e, e.intervalo + 4 * INTERVALOS_POR_DIA).estado;
  assert.deepEqual(tenderos(despues), tenderos(e));
  assert.equal(despues.registro.filter((r) => r.tipo === 'linea').length <= 2, true);
});

test('con menos vecinos se pasan los que haya: min(2, vecinos)', () => {
  for (const bots of [0, 1, 2, 3]) {
    const e = alCabo(calle({ bots }), INTERVALOS_POR_DIA);
    assert.equal(tenderos(e).length, Math.min(2, bots), `${bots} vecinos`);
  }
});

test('se pasa el restaurante que menos ha invertido; a igualdad, el de menor índice; y solo en su turno', () => {
  const e = calle();
  assert.equal(aprendizDeTendero(e), 1, 'todos a cero: el primero');
  for (const k of [1, 2, 4]) e.locales[k].niveles.rotulo = 3;
  assert.ok(inversionBase(e.locales[1]) > inversionBase(e.locales[3]));
  assert.equal(aprendizDeTendero(e), 3);
  while ((e.intervalo + 3 * 2) % PERIODO_BOTS !== 2) e.intervalo += 1; // el turno de otro (el del local 1 o el 2)
  turnoBots(e);
  assert.equal(tenderos(e).length, 0);
  while ((e.intervalo + 3 * 2) % PERIODO_BOTS !== 0) e.intervalo += 1;
  turnoBots(e);
  assert.deepEqual(tenderos(e), [3]);
  assert.equal(aprendizDeTendero(e), 5, 'el siguiente que menos lleva, no el que ya es tienda');
});

test('no vuelven atrás aunque la persona deje el comercio, y entonces su techo es el de todos', () => {
  const e = alCabo(calle(), INTERVALOS_POR_DIA);
  const antes = tenderos(e);
  const l = crearLocal('Otra vez bar');
  for (const k of ['prestigio', 'racha', 'sabotajes', 'defensas']) if (e.locales[0][k] !== undefined) l[k] = e.locales[0][k];
  l.stats = statsIniciales(e.intervalo);
  e.locales[0] = l;
  assert.equal(aprendizDeTendero(e), null);
  assert.equal(techoBots(e, LINEA_COMERCIO), techoBots(e));
  assert.deepEqual(tenderos(avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado), antes);
});

// ---------- El traspaso ----------

test('el traspaso: tienda de barrio recién abierta, con su nombre, su estrategia, sus precios y su historial', () => {
  const e = alCabo(calle({ linea: LINEA_RESTAURANTE }), 2 * INTERVALOS_POR_DIA);
  ponerTienda(e, 0);
  const k = aprendizDeTendero(e);
  const viejo = copia(e.locales[k]);
  pasarAlComercio(e, k);
  const l = e.locales[k];
  assert.equal(l.linea, LINEA_COMERCIO);
  assert.equal(l.categoria, 0);
  assert.ok(NOMBRES_BOTS_COMERCIO.includes(l.nombre));
  assert.ok(IDS_ESTRATEGIAS_COMERCIO.includes(l.bot.estrategia));
  assert.equal(l.estilo, ESTRATEGIAS[l.bot.estrategia].estilo);
  assert.equal(l.dinero, crearLocal('x', 0, LINEA_COMERCIO).dinero, 'empieza con lo de cualquiera');
  assert.equal(inversionBase(l), inversionBase(crearLocal('x', 0, LINEA_COMERCIO)), 'ni una compra');
  assert.deepEqual(Object.keys(l.platos), IDS_PRODUCTOS);
  for (const id of IDS_PRODUCTOS) assert.equal(l.platos[id].precio, precioBot(l.bot.estrategia, id, l), id);
  assert.equal(l.historial.length, (viejo.historial?.length ?? 0) + 1);
  assert.equal(l.historial.at(-1).ingresos, Math.floor(viejo.stats.ingresosTotales));
  assert.equal(l.historial.at(-1).linea, undefined, 'sin el campo, un restaurante');
  assert.equal(l.stats.hoy.dia, viejo.stats.hoy.dia);
  assert.equal(l.stats.clientesTotales, 0);
  for (const campo of ['prestigio', 'diaria', 'sabotajes', 'defensas']) assert.equal(l[campo], undefined, campo);
});

test('la novedad cuenta el cambio, y lo que hizo su restaurante conserva el nombre de entonces', () => {
  const e = calle();
  e.locales[1].nombre = 'Casa Paqui';
  e.registro.push({ intervalo: e.intervalo, local: 1, tipo: 'receta', id: IDS_PLATOS.at(-1) }, { intervalo: e.intervalo, local: 2, tipo: 'mejora', id: 'terraza', nivel: 1 });
  pasarAlComercio(e, 1);
  const nuevo = e.locales[1].nombre;
  const [receta, ajena, cambio] = e.registro;
  assert.deepEqual(cambio, { intervalo: e.intervalo, local: 1, tipo: 'linea', id: LINEA_COMERCIO, antes: 'Casa Paqui' });
  assert.ok(textoNovedad(e, cambio).startsWith(`Casa Paqui echa el cierre: ahora es ${nuevo}`), textoNovedad(e, cambio));
  assert.ok(textoNovedad(e, receta).startsWith('Casa Paqui estrena receta'), textoNovedad(e, receta));
  assert.equal(ajena.nombre, undefined);
  // Lo que haga desde ahora es de la tienda.
  e.registro.push({ intervalo: e.intervalo, local: 1, tipo: 'receta', id: 'pasta_arroz' });
  assert.ok(textoNovedad(e, e.registro.at(-1)).includes(nuevo));
});

test('nombres y estrategias: ninguno se repite en la calle, tampoco si ya lo usa una persona', () => {
  assert.equal(new Set([...NOMBRES_BOTS, ...NOMBRES_BOTS_COMERCIO]).size, NOMBRES_BOTS.length + NOMBRES_BOTS_COMERCIO.length);
  for (let semilla = 1; semilla <= 60; semilla++) {
    const e = calle({ semilla });
    pasarAlComercio(e, 1);
    pasarAlComercio(e, 2);
    assert.equal(new Set(e.locales.map((l) => l.nombre)).size, 6, `semilla ${semilla}`);
    assert.notEqual(e.locales[1].bot.estrategia, e.locales[2].bot.estrategia, `semilla ${semilla}`);
    const otra = calle({ semilla, nombre: ` ${e.locales[1].nombre.toUpperCase()} ` });
    pasarAlComercio(otra, 1);
    assert.notEqual(otra.locales[1].nombre, e.locales[1].nombre, `semilla ${semilla}`);
  }
});

// ---------- El restaurante, como siempre ----------

test('los vecinos que siguen con su restaurante deciden lo mismo haya o no tiendas en la calle', () => {
  const sin = calle({ linea: LINEA_RESTAURANTE });
  for (const l of sin.locales) l.dinero = 5e5;
  const con = copia(sin);
  pasarAlComercio(con, 1);
  for (const e of [sin, con]) for (let h = 0; h < 30; h++) { e.intervalo += PERIODO_BOTS; for (const k of [2, 3, 4, 5]) decidirBot(e, k, 1e7); }
  for (const k of [2, 3, 4, 5]) assert.deepEqual(con.locales[k], sin.locales[k], `local ${k}`);
  assert.ok(sin.locales[2].plano.objetos.length > 4, 'han comprado');
});

// ---------- Qué compran ----------

test('las estrategias solo hablan de cosas del comercio', () => {
  assert.deepEqual(IDS_ESTRATEGIAS_COMERCIO, ['descuento', 'ultramarinos', 'de_todo']);
  const validos = new Set([...IDS_MEJORAS_COMERCIO, ...IDS_OBJETOS_COMERCIO, 'receta']);
  for (const [id, est] of Object.entries(ESTRATEGIAS_COMERCIO)) {
    assert.equal(est.id, id);
    assert.ok(!IDS_ESTRATEGIAS.includes(id));
    assert.equal(ESTRATEGIAS[id], est);
    for (const peso of Object.keys(est.pesos)) assert.ok(validos.has(peso), `${id}: ${peso}`);
    for (const s of est.ofertas?.secciones ?? []) assert.ok(IDS_SECCIONES.includes(s), `${id}: ${s}`);
  }
});

test('precios: los de su estrategia, con las ofertas de «Todo rebajado» solo en sus secciones', () => {
  const l = crearLocal('Tienda', 1, LINEA_COMERCIO);
  for (const id of IDS_PRODUCTOS) {
    const ref = precioReferencia(id, l);
    const { ofertas, precio } = ESTRATEGIAS_COMERCIO.descuento;
    assert.equal(precioBot('descuento', id, l), Math.floor((ref * (ofertas.secciones.includes(PRODUCTOS[id].seccion) ? ofertas.precio : precio)) / 100), id);
    assert.equal(precioBot('ultramarinos', id, l), Math.floor((ref * 125) / 100), id);
    assert.equal(precioBot('de_todo', id, l), ref, id);
  }
});

test('con dinero, cada estrategia monta su tienda con cosas del comercio, bien colocadas, sin llenarla ni arruinarse', () => {
  for (const estrategia of IDS_ESTRATEGIAS_COMERCIO) {
    for (const categoria of [0, 2]) {
      const e = calle({ bots: 0, semilla: 9 });
      const b = crearLocal('Vecina', categoria, LINEA_COMERCIO);
      b.bot = { estrategia };
      b.stats = statsIniciales(e.intervalo);
      b.dinero = 3e7;
      e.locales.push(b);
      for (let h = 0; h < 30; h++) { e.intervalo += PERIODO_BOTS; decidirBot(e, 1, 1e9); }
      const donde = `${estrategia} ${categoria}`;
      assert.ok(b.dinero >= 0, donde);
      assert.deepEqual(Object.keys(b.niveles), IDS_MEJORAS_COMERCIO, donde);
      assert.equal(b.niveles.turno_noche, 0, donde);
      assert.ok(b.niveles.reponedor > 0, donde);
      assert.ok(Object.values(b.platos).filter((p) => p.desbloqueado).length > 4, donde);
      for (const tipo of Object.keys(b.poseidos)) {
        assert.ok(IDS_OBJETOS_COMERCIO.includes(tipo) && (OBJETOS[tipo].desdeCategoria ?? 0) <= categoria && !OBJETOS[tipo].requierePrestigio, `${donde} ${tipo}`);
      }
      for (const o of b.plano.objetos) assert.equal(comprobarColocacion(b, o.tipo, o.zona, o.x, o.y, o.rot, o.uid), null, `${donde} ${o.tipo}`);
      const a = analizarPlano(b);
      assert.equal(a.sinAcceso, 0, donde);
      assert.ok(a.cajas.length + a.cajasRapidas.length >= 2, `${donde}: sitio para la segunda caja`);
      assert.ok(a.ocupacion < 0.75, `${donde}: ${a.ocupacion}`);
    }
  }
});

// ---------- Hasta dónde ----------

test('techoBots: el tendero se mide con las personas que tienen un comercio; el restaurante, con todas, como siempre', () => {
  const e = calle({ linea: LINEA_RESTAURANTE });
  const otra = copia(e.locales[0]);
  e.locales.push(otra);
  e.locales[0].dinero = 1e7;
  for (const id of ['ampliacion', 'ampliacion', 'terraza', 'rotulo', 'toldo']) assert.equal(aplicarEnLocal(e.locales[0], { tipo: 'comprarMejora', id }), null, id);
  ponerTienda(e, 6);
  e.locales[6].dinero = 1e7;
  aplicarEnLocal(e.locales[6], { tipo: 'comprarMejora', id: 'reponedor' });
  const [restaurante, tienda] = [e.locales[0], e.locales[6]].map(inversionCarrera);
  assert.ok(restaurante > tienda && tienda > 0);
  assert.equal(techoBots(e), restaurante + TECHO_MARGEN);
  assert.equal(techoBots(e, LINEA_COMERCIO), tienda + TECHO_MARGEN);
});

test('si la persona no invierte, sus dos competidores no pasan del techo', () => {
  const e = alCabo(calle({ semilla: 3 }), 6 * INTERVALOS_POR_DIA);
  const techo = techoBots(e, LINEA_COMERCIO);
  assert.equal(techo, inversionBase(crearLocal('x', 0, LINEA_COMERCIO)) + TECHO_MARGEN, 'lo que trae la tienda y el margen');
  assert.equal(tenderos(e).length, 2);
  for (const k of tenderos(e)) {
    assert.ok(inversionBase(e.locales[k]) > techo - TECHO_MARGEN, 'algo compra');
    assert.ok(inversionBase(e.locales[k]) <= techo);
    assert.ok(e.locales[k].dinero >= 0);
  }
});

// ---------- Determinismo y servidor ----------

test('determinismo: igual de una vez que a trozos, y guardando y cargando por medio', () => {
  const fin = calle().intervalo + 4 * INTERVALOS_POR_DIA;
  const uno = avanzar(calle(), fin).estado;
  let trozos = calle();
  for (const paso of [5, 7, 100, 333]) trozos = JSON.parse(JSON.stringify(avanzar(trozos, trozos.intervalo + paso).estado));
  assert.deepEqual(avanzar(trozos, fin).estado, uno);
  assert.equal(tenderos(uno).length, 2);
});

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000;

test('servidor: el navegador predice el mismo traspaso, y un amigo que llega puede ocupar el hueco de una tienda', async () => {
  const almacen = crearAlmacenMemoria();
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana', bots: 5 }, T0, 77);
  const id = r.calle.id;
  ponerTienda(almacen.calles.get(id).estado, 0);
  const pedir = (t, usuario = 'ana') => atender(almacen, usuario, { op: 'sincronizar', calle: id, acciones: [] }, t);
  const visto = (await pedir(T0)).estado;
  const t = T0 + 90 * MS_POR_INTERVALO;
  const predicho = avanzar(visto, intervaloDesdeMs(t)).estado;
  assert.equal(tenderos(predicho).length, 2);
  const servidor = (await pedir(t)).estado;
  assert.deepEqual(servidor.locales.slice(1), predicho.locales.slice(1));
  assert.deepEqual(servidor.registro, predicho.registro);
  // Con Eli y Fran la calle se llena (8 locales): Beto ocupa el hueco del vecino que menos ha invertido y, si era una tienda, otro toma el relevo.
  for (const u of ['eli', 'fran']) await atender(almacen, u, { op: 'unirse', codigo: r.calle.codigo, nombreLocal: `Bar de ${u}` }, t);
  const beto = await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Bar Beto' }, t);
  assert.equal(beto.estado.locales[beto.calle.indice].linea, LINEA_RESTAURANTE);
  assert.equal(beto.estado.locales[beto.calle.indice].bot, undefined);
  const luego = (await pedir(t + 2 * PERIODO_BOTS * MS_POR_INTERVALO)).estado;
  assert.equal(luego.locales.length, 8);
  assert.equal(tenderos(luego).length, 2);
  assert.equal(new Set(luego.locales.map((l) => l.nombre)).size, 8);
});

test('eventos y clasificación: una calle mixta pasa por muchos días sin cifras raras', () => {
  let e = calle({ semilla: 12 });
  const eventos = new Set();
  for (let d = 0; d < 20; d++) {
    e = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
    eventos.add(e.barrio.evento.id);
    for (const l of e.locales) {
      assert.ok(Number.isInteger(l.dinero) && l.fama >= 1 && l.fama <= 5 && Number.isFinite(l.stats.ingresosTotales), l.nombre);
      assert.ok(datosNegocio(l).categorias[l.categoria]);
      if (l.bot) assert.equal(l.opiniones, undefined, 'los vecinos automáticos no llevan reseñas');
    }
  }
  assert.ok(eventos.size > 3);
  for (const k of [0, ...tenderos(e)]) assert.ok(e.locales[k].stats.clientesTotales > 0);
});
