// Decoración con sentido (0.22.0): catálogo nuevo sin duplicados y con estilos válidos, bono de estilo solo en los
// objetos nuevos, rendimiento decreciente por repetir el mismo tipo (sin cambiar nada hasta el umbral), que los
// bots no compran la decoración nueva y que un local sin ella tiene exactamente el ambiente de antes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLocal, estadisticasLocal } from '../js/sim/local.js';
import { analizarPlano, insertarObjeto } from '../js/sim/plano.js';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { aplicarAccion, aplicarEnLocal, motivoObjetoBloqueado } from '../js/sim/acciones.js';
import { decidirBot } from '../js/sim/bots.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { ESTILOS } from '../js/sim/datos/mejoras.js';
import {
  OBJETOS, IDS_OBJETOS, IDS_DECORACION, BONO_ESTILO, FACTOR_MEDIO, FACTOR_BAJO, UMBRALES_NUEVOS, esDecoracionNueva,
  coincideEstilo, umbralesRepeticion, factorRepeticion, factorNivel,
} from '../js/sim/datos/objetos.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';

const cerca = (a, b, msg = '') => assert.ok(Math.abs(a - b) < 1e-9, `${msg} ${a} ≈ ${b}`);

/** Local grande y rico, con el estilo dado y solo los objetos de `tipos` (lista de ids, repetidos si hace falta). */
function localCon(tipos, estilo = 'taberna') {
  const l = crearLocal('Prueba');
  l.dinero = 1e12;
  l.estilo = estilo;
  l.niveles.ampliacion = 8; // 14 × 8 de sala
  l.niveles.terraza = 3;
  l.plano.objetos = l.plano.objetos.filter((o) => o.zona === 'cocina'); // se quitan las mesas de la sala
  const siguiente = { sala: 0, terraza: 0 };
  for (const tipo of tipos) {
    const def = OBJETOS[tipo];
    const k = siguiente[def.zona]++;
    // En fila (sin importar que se solapen: analizarPlano solo mira que quepan en la zona).
    const por = Math.floor(14 / def.ancho);
    insertarObjeto(l, tipo, def.zona, (k % por) * def.ancho, def.zona === 'sala' ? 1 + Math.floor(k / por) % 7 : Math.floor(k / por) % 3, 0);
  }
  return l;
}
const repetir = (tipo, n) => Array.from({ length: n }, () => tipo);
const ambiente = (l) => analizarPlano(l).ambienteObjetos;

// ---------- Catálogo ----------

test('catálogo: entre 20 y 24 objetos decorativos nuevos, sin ids repetidos, con datos completos', () => {
  assert.ok(IDS_DECORACION.length >= 20 && IDS_DECORACION.length <= 24, `${IDS_DECORACION.length}`);
  assert.equal(new Set(IDS_OBJETOS).size, IDS_OBJETOS.length, 'ids únicos en todo el catálogo');
  assert.equal(new Set(IDS_DECORACION).size, IDS_DECORACION.length);
  const nombres = IDS_OBJETOS.map((id) => OBJETOS[id].nombre);
  assert.equal(new Set(nombres).size, nombres.length, 'nombres únicos');
  for (const id of IDS_DECORACION) {
    const o = OBJETOS[id];
    assert.ok(esDecoracionNueva(id), id);
    assert.ok(o.nombre && o.descripcion && o.icono, `${id}: textos e icono`);
    assert.ok(['sala', 'terraza'].includes(o.zona), `${id}: zona`);
    assert.ok([1, 2].includes(o.ancho) && o.alto === 1, `${id}: 1×1 o 2×1`);
    assert.ok(Number.isInteger(o.costeBase) && o.costeBase >= 1500 && o.costeBase <= 120000, `${id}: coste`);
    assert.ok(o.crecimiento >= 120 && o.crecimiento <= 200, `${id}: crecimiento`);
    assert.ok(Number.isInteger(o.efectos.ambiente) && o.efectos.ambiente > 0, `${id}: ambiente propio`);
    assert.deepEqual(Object.keys(o.efectos), ['ambiente'], `${id}: solo da ambiente`);
    assert.equal(o.requierePrestigio, undefined, `${id}: no es de prestigio`);
  }
});

test('catálogo: hay baratos, medios y caros, y cada estilo tiene varios objetos', () => {
  const costes = IDS_DECORACION.map((id) => OBJETOS[id].costeBase);
  assert.ok(costes.filter((c) => c <= 5000).length >= 6, 'baratos');
  assert.ok(costes.filter((c) => c >= 8000 && c <= 30000).length >= 6, 'medios');
  assert.ok(costes.filter((c) => c >= 40000).length >= 4, 'caros');
  assert.ok(IDS_DECORACION.some((id) => OBJETOS[id].zona === 'terraza'), 'terraza');
  // Más caro = no menos ambiente: ningún objeto barato gana a otro que cuesta el doble o más.
  for (const a of IDS_DECORACION) for (const b of IDS_DECORACION) {
    if (OBJETOS[b].costeBase >= 2 * OBJETOS[a].costeBase) assert.ok(OBJETOS[b].efectos.ambiente >= OBJETOS[a].efectos.ambiente, `${b} ≥ ${a}`);
  }
});

test('estilos: solo los 4 estilos del juego, 0–2 por objeto, algunos neutros y todos representados', () => {
  const validos = Object.keys(ESTILOS);
  assert.deepEqual([...validos].sort(), ['japones', 'moderno', 'rustico', 'taberna']);
  let neutros = 0;
  const cuenta = Object.fromEntries(validos.map((e) => [e, 0]));
  for (const id of IDS_DECORACION) {
    const e = OBJETOS[id].estilos;
    assert.ok(Array.isArray(e) && e.length <= 2, `${id}: estilos`);
    assert.equal(new Set(e).size, e.length, `${id}: sin repetir`);
    for (const x of e) { assert.ok(validos.includes(x), `${id}: ${x}`); cuenta[x] += 1; }
    if (e.length === 0) neutros += 1;
  }
  assert.ok(neutros >= 3, 'algunos neutros');
  for (const e of validos) assert.ok(cuenta[e] >= 4, `${e}: ${cuenta[e]} objetos`);
});

test('los objetos de antes no cambian: mismos datos y sin etiqueta de estilo', () => {
  // Datos de la 0.21.0 (id → [zona, costeBase, crecimiento, ambiente]).
  const antes = {
    mesa_2: ['sala', 1500, 130, undefined], mesa_4: ['sala', 4000, 135, undefined], mesa_6: ['sala', 9000, 140, undefined],
    barra: ['sala', 8000, 140, 2], planta: ['sala', 1500, 125, 3], lampara: ['sala', 3500, 130, 5],
    vitrina: ['sala', 9000, 140, 8], rincon_musica: ['sala', 40000, 160, 15], fogon: ['cocina', 3000, 150, undefined],
    fregadero: ['cocina', 2000, 150, undefined], freidora: ['cocina', 8000, 200, undefined], horno: ['cocina', 25000, 200, undefined],
    camara: ['cocina', 15000, 190, undefined], paellera: ['cocina', 50000, 200, undefined],
    mesa_terraza: ['terraza', 6000, 135, 1], maceta: ['terraza', 1200, 125, 2], estatua: ['sala', 120000, 200, 14],
    trofeos: ['sala', 200000, 200, 20], lampara_cristal: ['sala', 250000, 210, 18], fuente: ['sala', 500000, 220, 35],
    piano_cola: ['sala', 900000, 250, 50],
  };
  assert.equal(Object.keys(antes).length + IDS_DECORACION.length, IDS_OBJETOS.length);
  for (const [id, [zona, coste, crec, amb]] of Object.entries(antes)) {
    const o = OBJETOS[id];
    assert.deepEqual([o.zona, o.costeBase, o.crecimiento, o.efectos.ambiente], [zona, coste, crec, amb], id);
    assert.equal(o.estilos, undefined, `${id}: sin estilos`);
    assert.equal(esDecoracionNueva(id), false, id);
    assert.equal(coincideEstilo(id, 'taberna'), false, id);
  }
});

test('el estado guardado no cambia: los ids nuevos no hacen falta en partidas viejas', () => {
  assert.ok(VERSION_ESTADO >= 12); // las migraciones siguientes (v13: sabotajes) no tocan la decoración
  const l = crearLocal('Vieja');
  for (const id of IDS_DECORACION) assert.equal(l.poseidos[id], undefined, id);
});

// ---------- Bono de estilo ----------

test('bono de estilo: +25 % de ambiente solo si el estilo del local es uno de los del objeto', () => {
  assert.equal(BONO_ESTILO, 0.25);
  const neon = OBJETOS.neon; // moderno
  assert.deepEqual(neon.estilos, ['moderno']);
  cerca(ambiente(localCon(['neon'], 'moderno')), neon.efectos.ambiente * 1.25, 'moderno');
  for (const otro of ['taberna', 'rustico', 'japones']) cerca(ambiente(localCon(['neon'], otro)), neon.efectos.ambiente, otro);
  // Dos estilos: los dos dan el bono.
  const chimenea = OBJETOS.chimenea;
  for (const e of chimenea.estilos) cerca(ambiente(localCon(['chimenea'], e)), chimenea.efectos.ambiente * 1.25, e);
  cerca(ambiente(localCon(['chimenea'], 'moderno')), chimenea.efectos.ambiente);
  // Neutro: igual en todos los estilos.
  const neutro = IDS_DECORACION.find((id) => OBJETOS[id].estilos.length === 0 && OBJETOS[id].zona === 'sala');
  for (const e of Object.keys(ESTILOS)) cerca(ambiente(localCon([neutro], e)), OBJETOS[neutro].efectos.ambiente, e);
});

test('bono de estilo: los objetos de antes no lo reciben en ningún estilo', () => {
  for (const id of ['planta', 'lampara', 'vitrina', 'rincon_musica', 'barra', 'maceta', 'estatua', 'fuente']) {
    for (const e of Object.keys(ESTILOS)) cerca(ambiente(localCon([id], e)), OBJETOS[id].efectos.ambiente, `${id} ${e}`);
  }
});

test('bono de estilo: se aplica a lo mejorado y la caché del análisis lo sigue al cambiar de estilo', () => {
  const l = localCon(['biombo'], 'japones');
  const base = OBJETOS.biombo.efectos.ambiente;
  cerca(ambiente(l), base * 1.25);
  l.plano.objetos.find((o) => o.tipo === 'biombo').nivel = 3;
  cerca(ambiente(l), base * factorNivel(3) * 1.25);
  l.estilo = 'taberna'; // el mismo local (misma caché) con otro estilo
  cerca(ambiente(l), base * factorNivel(3));
  l.estilo = 'japones';
  cerca(ambiente(l), base * factorNivel(3) * 1.25);
  // El ambiente del local lo recoge (estadisticasLocal).
  cerca(estadisticasLocal(l).ambiente, (20 + base * factorNivel(3) * 1.25) * analizarPlano(l).agobio);
});

// ---------- Rendimiento decreciente ----------

test('factorRepeticion: 1, 0,5 y 0,25, sin subir nunca y sin tocar lo que no decrece', () => {
  assert.deepEqual(UMBRALES_NUEVOS, [3, 6]);
  assert.equal(FACTOR_MEDIO, 0.5);
  assert.equal(FACTOR_BAJO, 0.25);
  for (const id of IDS_DECORACION) {
    assert.deepEqual(umbralesRepeticion(id), [3, 6], id);
    const valores = Array.from({ length: 12 }, (_, k) => factorRepeticion(id, k));
    assert.deepEqual(valores, [1, 1, 1, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25], id);
  }
  for (const id of ['planta', 'lampara', 'vitrina', 'rincon_musica', 'maceta', 'barra']) {
    const [n1, n2] = umbralesRepeticion(id);
    assert.ok(n1 > 3 && n2 > n1, `${id}: umbrales`);
    let previo = 1;
    for (let k = 0; k < n2 + 10; k++) {
      const f = factorRepeticion(id, k);
      assert.ok(f <= previo, `${id} ${k}: monótono`);
      previo = f;
      if (k < n1) assert.equal(f, 1, `${id} ${k}: igual que antes`);
    }
    assert.equal(factorRepeticion(id, n1), FACTOR_MEDIO);
    assert.equal(factorRepeticion(id, n2), FACTOR_BAJO);
  }
  // Lo que no es ambiental, los exclusivos del prestigio y las mesas no decrecen.
  for (const id of ['mesa_2', 'mesa_4', 'mesa_6', 'mesa_terraza', 'fogon', 'fregadero', 'camara', 'estatua', 'trofeos', 'lampara_cristal', 'fuente', 'piano_cola']) {
    assert.equal(umbralesRepeticion(id), null, id);
    assert.equal(factorRepeticion(id, 50), 1, id);
  }
});

test('ambiente decreciente de la decoración nueva: 1.ª–3.ª al 100 %, 4.ª–6.ª al 50 % y 7.ª en adelante al 25 %', () => {
  const a = OBJETOS.cortinas.efectos.ambiente; // neutro: sin bono de estilo
  assert.equal(OBJETOS.cortinas.estilos.length, 0);
  const esperado = (n) => {
    let t = 0;
    for (let k = 0; k < n; k++) t += a * (k < 3 ? 1 : k < 6 ? 0.5 : 0.25);
    return t;
  };
  let previo = 0;
  for (let n = 1; n <= 12; n++) {
    const v = ambiente(localCon(repetir('cortinas', n)));
    cerca(v, esperado(n), `${n} cortinas`);
    assert.ok(v > previo, `${n}: sigue sumando algo`);
    previo = v;
  }
  for (let n = 1; n <= 3; n++) cerca(ambiente(localCon(repetir('cortinas', n))), n * a, 'hasta 3 no cambia');
  // El bono de estilo y el rendimiento se multiplican.
  const moderno = OBJETOS.espejo_pared.efectos.ambiente;
  cerca(ambiente(localCon(repetir('espejo_pared', 4), 'moderno')), (3 * moderno + 0.5 * moderno) * 1.25);
});

test('el rendimiento decreciente cuenta cada tipo por separado y a partir de las unidades colocadas', () => {
  const a = OBJETOS.cortinas.efectos.ambiente, b = OBJETOS.biombo.efectos.ambiente;
  // 3 de cada: nada decrece.
  cerca(ambiente(localCon([...repetir('cortinas', 3), ...repetir('biombo', 3)], 'taberna')), 3 * a + 3 * b);
  // Una guardada en el almacén no cuenta: se mira lo que está en el plano.
  const l = localCon(repetir('cortinas', 4));
  const antes = ambiente(l);
  l.plano.objetos.pop();
  assert.ok(ambiente(l) > antes - a, 'quitar la 4.ª solo quita su mitad');
  cerca(ambiente(l), 3 * a);
});

test('los objetos de antes: con las cantidades que compran los bots y el jugador razonable el ambiente es el de siempre', () => {
  // Máximos medidos con herramientas/politicas.mjs (3 semillas × 80 días): bots hasta 22 plantas y 33 macetas.
  const casos = { planta: 30, lampara: 24, vitrina: 15, rincon_musica: 8, barra: 8, maceta: 39 };
  for (const [tipo, n] of Object.entries(casos)) {
    const l = localCon(repetir(tipo, n));
    cerca(ambiente(l), n * OBJETOS[tipo].efectos.ambiente, `${n} × ${tipo}`);
  }
  // Y pasado el umbral sí decrecen (tope contra el «cien macetas»).
  const [n1] = umbralesRepeticion('planta');
  assert.ok(ambiente(localCon(repetir('planta', n1 + 4))) < (n1 + 4) * OBJETOS.planta.efectos.ambiente);
});

test('un local sin decoración nueva tiene exactamente el ambiente de antes (suma directa, con niveles)', () => {
  const tipos = ['planta', 'planta', 'lampara', 'vitrina', 'rincon_musica', 'maceta', 'maceta', 'barra', 'mesa_terraza', 'estatua'];
  for (const estilo of Object.keys(ESTILOS)) {
    const l = localCon(tipos, estilo);
    l.plano.objetos.find((o) => o.tipo === 'lampara').nivel = 2;
    l.plano.objetos.find((o) => o.tipo === 'vitrina').nivel = 3;
    let directo = 0;
    for (const o of l.plano.objetos) {
      const amb = OBJETOS[o.tipo].efectos.ambiente ?? 0;
      directo += o.nivel > 1 ? amb * factorNivel(o.nivel) : amb;
    }
    assert.equal(ambiente(l), directo, estilo); // igualdad exacta, no aproximada
  }
  // El local inicial: 20 de base y nada más.
  const inicial = crearLocal('Inicial');
  assert.equal(analizarPlano(inicial).ambienteObjetos, 0);
  assert.equal(estadisticasLocal(inicial).ambiente, 20 * analizarPlano(inicial).agobio);
});

// ---------- Compra y bots ----------

test('el jugador compra y coloca la decoración nueva como cualquier objeto', () => {
  const e = crearEstado({ semilla: 3, nombre: 'Casa', ahoraMs: EPOCA_MS });
  e.locales[0].dinero = 1e9;
  e.locales[0].niveles.terraza = 1;
  for (const id of IDS_DECORACION) {
    assert.equal(motivoObjetoBloqueado(e.locales[0], id), null, id);
    const r = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: id });
    assert.equal(r.ok, true, `${id}: ${r.error}`);
    assert.equal(r.estado.locales[0].almacen[id], 1, id);
  }
});

test('los bots no compran decoración nueva, aunque tengan todo el dinero', () => {
  const e = crearEstado({ semilla: 5, nombre: 'Casa', ahoraMs: EPOCA_MS, bots: 1 });
  const b = e.locales[1];
  b.dinero = 1e12;
  b.niveles.ampliacion = 8;
  b.niveles.terraza = 3;
  for (const id of IDS_DECORACION) assert.ok(motivoObjetoBloqueado(b, id), id);
  for (let k = 0; k < 40; k++) {
    e.intervalo += 12;
    decidirBot(e, 1, Infinity);
  }
  assert.ok(Object.keys(b.poseidos).length > 3, 'sí compró otras cosas');
  for (const id of IDS_DECORACION) {
    assert.equal(b.poseidos[id] ?? 0, 0, id);
    assert.equal(b.almacen[id] ?? 0, 0, id);
  }
  assert.equal(aplicarEnLocal(b, { tipo: 'comprarObjeto', objeto: 'cuadro' }) === null, false, 'la acción también se rechaza');
  // En una calle entera, durante unos días, tampoco.
  let calle = crearEstado({ semilla: 5, nombre: 'Casa', ahoraMs: EPOCA_MS, bots: BOTS_POR_CALLE });
  calle = avanzar(calle, calle.intervalo + 3 * INTERVALOS_POR_DIA).estado;
  for (const l of calle.locales.slice(1)) for (const id of IDS_DECORACION) assert.equal(l.poseidos[id] ?? 0, 0, `${l.nombre}: ${id}`);
});
