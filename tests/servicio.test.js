import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLocal } from '../js/sim/local.js';
import { zonasDelLocal, analizarPlano, comprobarColocacion, insertarObjeto, autocolocar } from '../js/sim/plano.js';
import { crearPrng } from '../js/sim/prng.js';
import { crearServicio, crearCaminos } from '../js/ui/servicio.js';

function aleatorio(semilla = 7) {
  return crearPrng(semilla);
}

/** Simula el servicio paso a paso y anota por qué estados pasa cada mesa y qué hacen los camareros. */
function simular(local, { segundos = 120, ocupacion = 1, camareros = 1, cocineros = 1, semilla = 7 } = {}) {
  const s = crearServicio({ aleatorio: aleatorio(semilla) });
  const zonas = zonasDelLocal(local);
  const analisis = analizarPlano(local);
  const historia = new Map();
  const tareas = new Set();
  let estado;
  let quietoEnPase = 0;
  for (let t = 0; t < segundos; t += 0.05) {
    estado = s.actualizar({ local, zonas, analisis, ocupacion, camareros, cocineros }, 0.05);
    for (const [uid, m] of estado.mesas) {
      const h = historia.get(uid) ?? [];
      if (h.at(-1) !== m.estado) h.push(m.estado);
      historia.set(uid, h);
    }
    for (const c of estado.camareros) {
      if (c.tarea) tareas.add(c.tarea);
      if (!c.tarea && !c.andando) quietoEnPase++;
    }
  }
  return { estado, historia, tareas, quietoEnPase };
}

test('el ciclo completo: llegan, leen la carta, llaman, piden, esperan, comen, se van y se limpia', () => {
  const { historia, tareas } = simular(crearLocal('A'));
  // Una mesa recién limpia puede recibir otro grupo en el mismo instante: tras «sucia» viene «libre» o «llegando».
  const ciclo = /llegando → carta → llamando → pidiendo → esperando → comiendo → sucia → (libre|llegando)/;
  for (const [uid, h] of historia) {
    const texto = h.join(' → ');
    assert.match(texto, ciclo, `mesa ${uid}: ${texto}`);
  }
  assert.deepEqual([...tareas].sort(), ['limpiar', 'nota', 'servir']);
});

test('sin clientes no entra nadie y el camarero espera quieto junto al pase', () => {
  const local = crearLocal('A');
  const { estado, historia, quietoEnPase } = simular(local, { segundos: 20, ocupacion: 0 });
  assert.equal(estado.clientes.length, 0);
  for (const h of historia.values()) assert.deepEqual(h, ['libre']);
  const pase = crearCaminos(local, zonasDelLocal(local)).pase;
  const [c] = estado.camareros;
  assert.equal(c.andando, false);
  assert.ok(Math.abs(c.x - pase.x) + Math.abs(c.y - pase.y) < 0.01, `camarero en ${c.x},${c.y}`);
  assert.ok(quietoEnPase > 300);
});

test('la ocupación marca cuánta gente se sienta', () => {
  const local = crearLocal('A');
  for (let i = 0; i < 3; i++) {
    const fallo = comprobarColocacion(local, 'mesa_4', 'sala', 1 + (i % 2) * 3, 2 - Math.floor(i / 2) * 2 + (i === 2 ? 1 : 0), 0);
    if (!fallo) insertarObjeto(local, 'mesa_4', 'sala', 1 + (i % 2) * 3, 2 - Math.floor(i / 2) * 2 + (i === 2 ? 1 : 0), 0);
  }
  const plazas = analizarPlano(local).plazas;
  const { estado } = simular(local, { segundos: 15, ocupacion: 0.5, camareros: 2 });
  let dentro = 0;
  for (const m of estado.mesas.values()) dentro += m.sentados;
  const andando = estado.clientes.filter((c) => c.andando).length;
  assert.ok(dentro + andando <= Math.round(plazas * 0.5) + 1, `${dentro} sentados y ${andando} andando de ${plazas} plazas`);
  assert.ok(dentro > 0);
});

test('los caminos de la calle a la mesa y del pase a la mesa acaban junto a la mesa', () => {
  const local = crearLocal('A');
  const zonas = zonasDelLocal(local);
  const c = crearCaminos(local, zonas);
  for (const o of local.plano.objetos.filter((x) => x.zona === 'sala')) {
    for (const camino of [c.paseAMesa(o), c.calleAMesa(o, 1)]) {
      const fin = camino.at(-1);
      const dx = fin.x < o.x ? o.x - fin.x : fin.x - o.x;
      assert.equal(fin.zona, 'sala');
      assert.ok(dx <= 2 && Math.abs(fin.y - o.y) <= 1, `fin ${fin.x},${fin.y} para ${o.tipo} en ${o.x},${o.y}`);
    }
  }
});

test('también sirve en la terraza', () => {
  const local = crearLocal('A');
  local.niveles.terraza = 2;
  const fallo = comprobarColocacion(local, 'mesa_terraza', 'terraza', 1, 0, 0);
  assert.equal(fallo, null);
  const o = insertarObjeto(local, 'mesa_terraza', 'terraza', 1, 0, 0);
  const { historia } = simular(local, { segundos: 150, camareros: 2 });
  const h = historia.get(o.uid ?? local.plano.objetos.at(-1).uid).join(' → ');
  assert.match(h, /llegando → carta → llamando → pidiendo → esperando → comiendo → sucia → (libre|llegando)/);
});

/** Un local con una barra colocada en la sala, y el uid de la barra. */
function localConBarra() {
  const local = crearLocal('A');
  local.niveles.ampliacion = 3;
  const p = autocolocar(local, 'barra');
  assert.ok(p, 'hay sitio para la barra');
  insertarObjeto(local, 'barra', p.zona, p.x, p.y, p.rot);
  return { local, barra: local.plano.objetos.at(-1) };
}

test('en la barra cada taburete es un puesto propio, con un cliente solo', () => {
  const { local, barra } = localConBarra();
  const s = crearServicio({ aleatorio: aleatorio(3) });
  const zonas = zonasDelLocal(local);
  const analisis = analizarPlano(local);
  let estado;
  const fases = new Set();
  let variasFases = 0;
  for (let t = 0; t < 90; t += 0.05) {
    estado = s.actualizar({ local, zonas, analisis, ocupacion: 1, camareros: 2, cocineros: 1 }, 0.05);
    const taburetes = [...estado.mesas.entries()].filter(([, m]) => m.uid === barra.uid);
    assert.deepEqual(taburetes.map(([k]) => k), [`${barra.uid}:0`, `${barra.uid}:1`, `${barra.uid}:2`]);
    for (const [, m] of taburetes) {
      assert.ok(m.sentados <= 1, 'un solo cliente por taburete');
      assert.ok(m.platos <= 1);
      fases.add(m.estado);
    }
    const distintas = new Set(taburetes.map(([, m]) => m.estado).filter((e) => e !== 'libre'));
    if (distintas.size >= 2) variasFases++;
    // cada cliente de la barra ocupa un taburete distinto
    const sentadosBarra = estado.clientes.filter((c) => c.mesa === barra.uid && c.sentado).map((c) => c.asiento);
    assert.equal(new Set(sentadosBarra).size, sentadosBarra.length);
  }
  assert.ok(variasFases > 100, `taburetes en fases distintas a la vez durante ${variasFases} pasos`);
  assert.ok(fases.size >= 4, [...fases].join(', '));
});

test('el ciclo completo de un taburete, atendido por el camarero delante de él', () => {
  const { local, barra } = localConBarra();
  const s = crearServicio({ aleatorio: aleatorio(11) });
  const zonas = zonasDelLocal(local);
  const analisis = analizarPlano(local);
  const clave = `${barra.uid}:1`;
  const historia = [];
  const tareas = new Set();
  let cerca = 0;
  for (let t = 0; t < 200; t += 0.05) {
    const estado = s.actualizar({ local, zonas, analisis, ocupacion: 1, camareros: 1, cocineros: 1 }, 0.05);
    const m = estado.mesas.get(clave);
    if (historia.at(-1) !== m.estado) historia.push(m.estado);
    const [c] = estado.camareros;
    if (c.tarea && !c.andando && m.estado !== 'libre') {
      // trabajando en este taburete: de pie en la casilla de delante (y a menos de una casilla de su asiento)
      const { w, h } = { w: barra.rot ? 1 : 2, h: barra.rot ? 2 : 1 };
      const sx = barra.x + w / 2 + (barra.rot ? 0.25 : 0), sy = barra.y + h / 2 + (barra.rot ? 0 : 0.25);
      if (Math.hypot(c.x + 0.5 - sx, c.y + 0.5 - sy) < 1.3) cerca++;
    }
    if (c.tarea) tareas.add(c.tarea);
  }
  const texto = historia.join(' → ');
  assert.match(texto, /llegando → carta → llamando → pidiendo → esperando → comiendo → sucia → (libre|llegando)/);
  assert.deepEqual([...tareas].sort(), ['limpiar', 'nota', 'servir']);
  assert.ok(cerca > 0, 'el camarero se coloca junto al taburete que atiende');
});

test('el servicio avisa de cada entrada de clientes y de cada cobro (para campanilla y monedas)', () => {
  const s = crearServicio({ aleatorio: aleatorio(7) });
  const local = crearLocal('A');
  const zonas = zonasDelLocal(local);
  const analisis = analizarPlano(local);
  const vistos = { entra: 0, pago: 0 };
  for (let t = 0; t < 120; t += 0.05) {
    const est = s.actualizar({ local, zonas, analisis, ocupacion: 1, camareros: 1, cocineros: 1 }, 0.05);
    for (const e of est.eventos) {
      vistos[e.tipo]++;
      assert.ok(e.comensales >= 1 && e.uid !== undefined);
    }
  }
  assert.ok(vistos.entra > 0, 'entran clientes');
  assert.ok(vistos.pago > 0, 'pagan al irse');
});
