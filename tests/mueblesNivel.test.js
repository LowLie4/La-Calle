// Niveles de los muebles: acción mejorarObjeto, coste, límite por categoría, efectos, venta, migración v6 → v7
// y que el servidor la repite igual que el navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLocal, estadisticasLocal, maxNivelObjeto, multiplicadorCostes } from '../js/sim/local.js';
import { analizarPlano, insertarObjeto } from '../js/sim/plano.js';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import {
  aplicarAccion, aplicarEnLocal, costeMejoraObjeto, costeObjeto, invertidoEnNivel, valorVenta, nivelAVender,
  inversionBase,
} from '../js/sim/acciones.js';
import { OBJETOS, NIVEL_MAX_OBJETO, nivelObjeto, factorNivel } from '../js/sim/datos/objetos.js';
import { CATEGORIAS } from '../js/sim/datos/categorias.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';

const rico = (categoria = 0) => {
  const l = crearLocal('Prueba', categoria);
  l.dinero = 1e9;
  return l;
};
const objeto = (l, uid) => l.plano.objetos.find((o) => o.uid === uid);
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test('coste: nivel 2 = 3 × costeBase y nivel 3 = 8 × costeBase, escalado por la categoría', () => {
  assert.equal(costeMejoraObjeto('fogon', 1), 9000);
  assert.equal(costeMejoraObjeto('fogon', 2), 24000);
  assert.equal(costeMejoraObjeto('fogon', NIVEL_MAX_OBJETO), 0, 'no hay nivel 4');
  for (const tipo of Object.keys(OBJETOS)) {
    assert.equal(costeMejoraObjeto(tipo, 1), OBJETOS[tipo].costeBase * 3);
    assert.equal(costeMejoraObjeto(tipo, 2), OBJETOS[tipo].costeBase * 8);
  }
  const casa = { categoria: 1 };
  assert.equal(costeMejoraObjeto('planta', 1, casa), Math.floor((4500 * multiplicadorCostes(casa)) / 100));
  assert.equal(invertidoEnNivel('fogon', 1), 0);
  assert.equal(invertidoEnNivel('fogon', 3), 33000);
  // No depende de cuántas unidades tengas (a diferencia de comprar otra).
  assert.equal(costeMejoraObjeto('fogon', 1), costeMejoraObjeto('fogon', 1, { categoria: 0, poseidos: { fogon: 9 } }));
});

test('límite por categoría: el bar y la casa de comidas llegan al nivel 2; de la marisquería en adelante, al 3', () => {
  assert.deepEqual(CATEGORIAS.map((c) => c.nivelMueble), [2, 2, 3, 3, 3]);
  assert.deepEqual(CATEGORIAS.map((_, k) => maxNivelObjeto({ categoria: k })), [2, 2, 3, 3, 3]);
  const bar = rico(0);
  const dinero = bar.dinero;
  assert.equal(aplicarEnLocal(bar, { tipo: 'mejorarObjeto', uid: 3 }), null);
  assert.equal(objeto(bar, 3).nivel, 2);
  assert.equal(bar.dinero, dinero - 9000);
  assert.equal(aplicarEnLocal(bar, { tipo: 'mejorarObjeto', uid: 3 }), 'Ya está al máximo de esta categoría.');
  assert.equal(objeto(bar, 3).nivel, 2);
  const mar = rico(2);
  assert.equal(aplicarEnLocal(mar, { tipo: 'mejorarObjeto', uid: 3 }), null);
  assert.equal(aplicarEnLocal(mar, { tipo: 'mejorarObjeto', uid: 3 }), null);
  assert.equal(objeto(mar, 3).nivel, 3);
  assert.equal(aplicarEnLocal(mar, { tipo: 'mejorarObjeto', uid: 3 }), 'Ya está al nivel máximo.');
  // Sin dinero, con un uid que no existe o con basura, no cambia nada.
  const pobre = crearLocal('Pobre');
  pobre.dinero = 100;
  assert.equal(aplicarEnLocal(pobre, { tipo: 'mejorarObjeto', uid: 1 }), 'No tienes dinero suficiente.');
  assert.equal(objeto(pobre, 1).nivel, undefined);
  assert.equal(pobre.dinero, 100);
  for (const uid of [99, '1', null, 1.5, undefined]) {
    assert.equal(aplicarEnLocal(rico(), { tipo: 'mejorarObjeto', uid }), 'Ese objeto no está en el local.');
  }
});

test('nivelObjeto y factorNivel: sin campo es el 1; valores raros también', () => {
  assert.equal(nivelObjeto({}), 1);
  assert.equal(nivelObjeto({ nivel: 2 }), 2);
  assert.equal(nivelObjeto({ nivel: 9 }), NIVEL_MAX_OBJETO);
  for (const nivel of [0, -1, 2.5, '3', null]) assert.equal(nivelObjeto({ nivel }), 1);
  assert.deepEqual([1, 2, 3].map(factorNivel), [1, 1.15, 1.3]);
});

test('efectos en estadisticasLocal: +15 % / +30 % sobre el efecto de cada mueble; sin mejoras, todo igual', () => {
  const l = rico(2);
  const base = estadisticasLocal(l);
  const a0 = analizarPlano(l);
  assert.deepEqual([a0.factorFogones, a0.factorFregado, a0.factorCamaras, a0.propina, a0.mejorados], [1, 1, 1, 1, 0]);
  assert.equal(base.propina, 1);
  // Fogón (el único fuego): cocina un 15 % más rápido; fogones (para el personal) no cambia.
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: 3 });
  let s = estadisticasLocal(l);
  cerca(s.velocidad, base.velocidad * 1.15);
  assert.equal(s.fogones, base.fogones);
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: 3 });
  s = estadisticasLocal(l);
  cerca(s.velocidad, base.velocidad * 1.3);
  // Fregadero: friega un 15 % más.
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: 4 });
  s = estadisticasLocal(l);
  cerca(s.fregado, base.fregado * 1.15);
  assert.equal(s.analisis.fregaderos, 1);
  // Mesas: propina ponderada por plazas (una de las dos mesas de 2 al nivel 2: la mitad de las plazas).
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: 1 });
  s = estadisticasLocal(l);
  cerca(s.propina, 1 + 0.05 / 2);
  assert.equal(s.asientos, base.asientos, 'no cambian las plazas');
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: 2 });
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: 2 });
  cerca(estadisticasLocal(l).propina, 1 + (0.05 * 1 * 2 + 0.05 * 2 * 2) / 4);
  // Cámara: +15 % de su frescura.
  const c = rico(2);
  const uidCamara = insertarObjeto(c, 'camara', 'cocina', 0, 0, 0);
  const sinMejora = estadisticasLocal(c).calidad;
  aplicarEnLocal(c, { tipo: 'mejorarObjeto', uid: uidCamara });
  cerca(estadisticasLocal(c).calidad, sinMejora * (1 + 0.06 * 1.15) / 1.06);
  // Decoración: más ambiente (con el agobio del plano).
  const d = rico(2);
  const uidPlanta = insertarObjeto(d, 'planta', 'sala', 0, 3, 0);
  const amb = estadisticasLocal(d);
  aplicarEnLocal(d, { tipo: 'mejorarObjeto', uid: uidPlanta });
  const amb2 = estadisticasLocal(d);
  cerca(amb2.ambiente, amb.ambiente + 3 * 0.15 * amb.analisis.agobio);
  assert.equal(amb2.analisis.mejorados, 1);
});

test('las cámaras que no suman calidad (más de 5) tampoco suman con su nivel', () => {
  const l = rico(4);
  l.niveles.ampliacion = 8;
  const uids = [];
  for (let k = 0; k < 6; k++) uids.push(insertarObjeto(l, 'camara', 'cocina', k, 2, 0));
  const antes = estadisticasLocal(l).calidad;
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: uids[5] });
  const a = analizarPlano(l);
  cerca(a.factorCamaras, (1.15 + 4) / 5); // la mejorada entra entre las 5 útiles
  assert.ok(estadisticasLocal(l).calidad > antes);
});

test('guardar y vender: el nivel se conserva en el almacén y la venta devuelve la mitad de lo invertido en mejoras', () => {
  const l = rico(0);
  aplicarEnLocal(l, { tipo: 'mejorarObjeto', uid: 1 }); // mesa para dos al nivel 2
  assert.equal(inversionBase(l), inversionBase(crearLocal('x')) + costeMejoraObjeto('mesa_2', 1));
  assert.equal(aplicarEnLocal(l, { tipo: 'guardarObjeto', uid: 1 }), null);
  assert.deepEqual(l.almacenNiveles, { mesa_2: [2] });
  assert.equal(nivelAVender(l, 'mesa_2'), 2);
  // Al colocarla otra vez, vuelve con su nivel.
  assert.equal(aplicarEnLocal(l, { tipo: 'colocarObjeto', objeto: 'mesa_2', zona: 'sala', x: 0, y: 2, rot: 0 }), null);
  assert.equal(l.plano.objetos.at(-1).nivel, 2);
  assert.equal(l.almacenNiveles.mesa_2, undefined);
  // Con una de nivel 1 y otra de nivel 2 guardadas, primero se vende la de nivel 1.
  aplicarEnLocal(l, { tipo: 'guardarObjeto', uid: l.plano.objetos.at(-1).uid });
  aplicarEnLocal(l, { tipo: 'guardarObjeto', uid: 2 });
  assert.equal(l.almacen.mesa_2, 2);
  assert.equal(nivelAVender(l, 'mesa_2'), 1);
  let dinero = l.dinero;
  assert.equal(aplicarEnLocal(l, { tipo: 'venderObjeto', objeto: 'mesa_2' }), null);
  assert.equal(l.dinero - dinero, Math.floor(costeObjeto('mesa_2', 1) / 2));
  assert.deepEqual(l.almacenNiveles, { mesa_2: [2] });
  dinero = l.dinero;
  const esperado = valorVenta('mesa_2', l.poseidos.mesa_2, l, 2);
  assert.equal(esperado, Math.floor(costeObjeto('mesa_2', 0) / 2) + Math.floor(costeMejoraObjeto('mesa_2', 1) / 2));
  assert.equal(aplicarEnLocal(l, { tipo: 'venderObjeto', objeto: 'mesa_2' }), null);
  assert.equal(l.dinero - dinero, esperado);
  assert.equal(l.almacenNiveles.mesa_2, undefined);
  assert.equal(l.almacen.mesa_2, undefined);
});

test('migración v6 → v7: los muebles quedan en el nivel 1 y nada más cambia', () => {
  const e = crearEstado({ semilla: 21, nombre: 'Casa Vieja', ahoraMs: EPOCA_MS + 7e6, bots: 5 });
  const v6 = structuredClone(e);
  v6.version = 6;
  const m = migrarEstado(6, structuredClone(v6));
  assert.ok(VERSION_ESTADO >= 7); // las migraciones siguientes (v8: eventos de calle) no tocan los muebles
  assert.equal(m.version, VERSION_ESTADO);
  assert.deepEqual({ ...m, version: 6 }, v6);
  assert.ok(m.locales.every((l) => l.plano.objetos.every((o) => nivelObjeto(o) === 1 && o.nivel === undefined)));
  // Un nivel que no es válido (partida manipulada) se quita; uno válido se conserva.
  const raro = structuredClone(v6);
  raro.locales[0].plano.objetos[0].nivel = 7;
  raro.locales[0].plano.objetos[1].nivel = 2;
  const mr = migrarEstado(6, raro);
  assert.equal(mr.locales[0].plano.objetos[0].nivel, undefined);
  assert.equal(mr.locales[0].plano.objetos[1].nivel, 2);
  // Y se sigue jugando: la partida migrada avanza y deja mejorar.
  const { estado } = avanzar(m, m.intervalo + 12);
  estado.locales[0].dinero = 1e6;
  assert.equal(aplicarAccion(estado, { tipo: 'mejorarObjeto', uid: 3 }).ok, true);
});

test('determinismo: las mismas mejoras dan el mismo estado, y las mesas mejoradas cobran más', () => {
  const jugar = (mejorar) => {
    let e = crearEstado({ semilla: 5, nombre: 'Casa Lola', ahoraMs: EPOCA_MS + 3e7, bots: 5 });
    e.locales[0].dinero = 500000;
    if (mejorar) for (const uid of [1, 2, 3, 4]) e = aplicarAccion(e, { tipo: 'mejorarObjeto', uid }).estado;
    else e.locales[0].dinero -= 2 * 4500 + 9000 + 6000;
    return avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  };
  const a = jugar(true), b = jugar(true), c = jugar(false);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.ok(a.locales[0].stats.ingresosTotales > c.locales[0].stats.ingresosTotales, 'la propina y la cocina rápida se notan');
});

test('servidor: repite mejorarObjeto igual que el navegador', async () => {
  const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
  const almacen = crearAlmacenMemoria();
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana' }, T0, 4321);
  const id = r.calle.id;
  almacen.calles.get(id).estado.locales[0].dinero = 200000;
  const inicio = structuredClone(almacen.calles.get(id).estado);
  const i = r.estado.intervalo;
  const acciones = [
    { intervalo: i + 2, accion: { tipo: 'mejorarObjeto', uid: 3 } },
    { intervalo: i + 3, accion: { tipo: 'mejorarObjeto', uid: 3 } }, // bar: máximo nivel 2 → rechazada
    { intervalo: i + 4, accion: { tipo: 'mejorarObjeto', uid: 1 } },
    { intervalo: i + 6, accion: { tipo: 'guardarObjeto', uid: 1 } },
    { intervalo: i + 7, accion: { tipo: 'venderObjeto', objeto: 'mesa_2' } },
  ];
  let local = inicio;
  for (const a of acciones) {
    local = avanzar(local, a.intervalo).estado;
    const x = aplicarAccion(local, a.accion);
    if (x.ok) local = x.estado;
  }
  local = avanzar(local, i + 30).estado;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones }, EPOCA_MS + (i + 30) * MS_POR_INTERVALO);
  assert.deepEqual(s.rechazadas.map((x) => x.n), [1]);
  assert.equal(s.estado.locales[0].plano.objetos.find((o) => o.uid === 3).nivel, 2);
  // Hasta cuándo abre y cuenta como presente lo marca el servidor (marcarPresencia); el resto, igual.
  const sinCierre = (e) => JSON.stringify(e.locales.map(({ abiertoHasta, presenteHasta, ...resto }) => resto));
  assert.equal(sinCierre(s.estado), sinCierre(local));
});
