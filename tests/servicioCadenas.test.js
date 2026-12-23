// Los camareros encadenan mesas en un mismo viaje (docs/arbol-prestigio.md, 4.4): solo decorado, en js/ui/servicio.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLocal } from '../js/sim/local.js';
import { zonasDelLocal, analizarPlano, autocolocar, insertarObjeto, dimensiones } from '../js/sim/plano.js';
import { crearPrng } from '../js/sim/prng.js';
import { crearServicio, crearCaminos, encadenesPorViaje, MAX_PASO_ENCADENADO } from '../js/ui/servicio.js';

/** Un local con sitio y varias mesas; `ruta` es el nivel de «Ruta combinada». */
function localGrande({ ruta = 0, mesas = 6, terraza = 0 } = {}) {
  const local = crearLocal('A', 2);
  local.niveles.ampliacion = 3;
  local.niveles.terraza = terraza;
  for (let i = 0; i < mesas; i++) {
    const p = autocolocar(local, 'mesa_4');
    if (p) insertarObjeto(local, 'mesa_4', p.zona, p.x, p.y, p.rot);
  }
  if (terraza) {
    const p = autocolocar(local, 'mesa_terraza');
    if (p) insertarObjeto(local, 'mesa_terraza', p.zona, p.x, p.y, p.rot);
  }
  if (ruta) local.prestigio = { ...local.prestigio, mejoras: { ...local.prestigio?.mejoras, ruta_combinada: ruta } };
  return local;
}

/** Simula y devuelve los viajes de cada camarero (tareas seguidas sin pasar por estar libre) y la historia de cada mesa. */
function simular(local, { segundos = 240, camareros = 2, semilla = 5, cada = null } = {}) {
  const s = crearServicio({ aleatorio: crearPrng(semilla) });
  const zonas = zonasDelLocal(local);
  const analisis = analizarPlano(local);
  const viajes = [];
  const enCurso = [];
  const historia = new Map();
  for (let t = 0; t < segundos; t += 0.05) {
    const e = s.actualizar({ local, zonas, analisis, ocupacion: 1, camareros, cocineros: 3 }, 0.05);
    cada?.(e);
    e.camareros.forEach((c, i) => {
      if (!c.tarea) { if (enCurso[i]) viajes.push(enCurso[i].tareas); enCurso[i] = null; return; }
      enCurso[i] ??= { tareas: [], trabajando: false };
      const v = enCurso[i];
      if (c.trabajando && !v.trabajando) v.tareas.push(c.tarea); // una visita a una mesa
      v.trabajando = c.trabajando;
    });
    for (const [k, m] of e.mesas) {
      const h = historia.get(k) ?? [];
      if (h.at(-1) !== m.estado) h.push(m.estado);
      historia.set(k, h);
    }
  }
  return { viajes, historia };
}

test('encadenes por viaje: uno para todos y uno más por nivel de «Ruta combinada»', () => {
  assert.deepEqual([0, 1, 2, 3].map((ruta) => encadenesPorViaje(localGrande({ ruta, mesas: 0 }))), [1, 2, 3, 4]);
});

test('sin el nodo, los camareros visitan como mucho dos mesas por viaje; con él, más, y nunca más de las que tocan', () => {
  const sin = simular(localGrande()).viajes.map((v) => v.length);
  assert.ok(sin.length > 10, `${sin.length} viajes`);
  assert.equal(Math.max(...sin), 2, 'encadenan una');
  for (const ruta of [1, 2, 3]) {
    let mayor = 0;
    for (const semilla of [5, 6, 7, 8]) {
      const con = simular(localGrande({ ruta, mesas: 9 }), { semilla, camareros: 1 }).viajes.map((v) => v.length);
      mayor = Math.max(mayor, ...con);
    }
    assert.ok(mayor > 2 && mayor <= 2 + ruta, `ruta ${ruta}: el viaje más largo visita ${mayor} mesas`);
  }
});

test('recoger una mesa cierra el viaje: con los platos sucios no se atiende a nadie más', () => {
  const { viajes } = simular(localGrande({ ruta: 3, mesas: 9 }), { segundos: 400 });
  assert.ok(viajes.some((v) => v.length > 1 && v.at(-1) === 'limpiar'), 'alguna recogida encadenada');
  for (const v of viajes) {
    assert.ok(v.indexOf('limpiar') === -1 || v.indexOf('limpiar') === v.length - 1, v.join(' → '));
    assert.ok(v.indexOf('servir') <= 0, `servir solo es lo primero: ${v.join(' → ')}`);
  }
});

test('encadenando, cada mesa sigue pasando por todo su ciclo y ninguna se queda sin atender', () => {
  const orden = ['libre', 'llegando', 'carta', 'llamando', 'pidiendo', 'esperando', 'comiendo', 'sucia'];
  for (const ruta of [0, 3]) {
    const { historia } = simular(localGrande({ ruta, terraza: 2 }), { segundos: 500, camareros: 3 });
    assert.ok(historia.size >= 5);
    for (const [k, h] of historia) {
      assert.ok(h.filter((e) => e === 'comiendo').length >= 2, `mesa ${k}: ${h.join(' → ')}`);
      for (let i = 1; i < h.length; i++) {
        const paso = (orden.indexOf(h[i]) - orden.indexOf(h[i - 1]) + orden.length) % orden.length;
        // De una fase se pasa a la siguiente; solo «libre» puede no verse, si entra otro grupo en el mismo instante.
        assert.ok(paso === 1 || (h[i - 1] === 'sucia' && h[i] === 'llegando') || (i === 1 && h[0] === 'libre'), `mesa ${k}: ${h[i - 1]} → ${h[i]}`);
      }
    }
  }
});

test('nadie da saltos: entre dos fotogramas un camarero nunca se mueve más de lo que anda (salvo al cruzar la puerta)', () => {
  let antes = [];
  simular(localGrande({ ruta: 3, mesas: 9, terraza: 2 }), {
    camareros: 3,
    cada: (e) => {
      e.camareros.forEach((c, i) => {
        const a = antes[i];
        if (a && a.zona === c.zona) assert.ok(Math.hypot(c.x - a.x, c.y - a.y) < 0.75, `salto de ${a.x},${a.y} a ${c.x},${c.y} (${c.tarea})`);
      });
      antes = e.camareros;
    },
  });
});

test('entreMesas: dentro de la misma zona, desde donde se está y sin pisar muebles; a otra zona, no', () => {
  const local = localGrande({ mesas: 6, terraza: 2 });
  const c = crearCaminos(local, zonasDelLocal(local));
  const enSala = local.plano.objetos.filter((o) => o.zona === 'sala' && o.tipo.startsWith('mesa'));
  const desde = c.paseAMesa(enSala[0]).at(-1);
  const camino = c.entreMesas({ ...desde, x: desde.x + 0.2 }, enSala.at(-1));
  assert.deepEqual(camino[0], { zona: 'sala', x: desde.x + 0.2, y: desde.y });
  for (const q of camino.slice(1)) {
    for (const o of local.plano.objetos.filter((x) => x.zona === 'sala')) {
      const { w, h } = dimensiones(o.tipo, o.rot);
      assert.ok(!(q.x >= o.x && q.x < o.x + w && q.y >= o.y && q.y < o.y + h), `pisa ${o.tipo} en ${q.x},${q.y}`);
    }
  }
  const fuera = local.plano.objetos.find((o) => o.zona === 'terraza');
  if (fuera) assert.equal(c.entreMesas(desde, fuera), null);
  assert.ok(MAX_PASO_ENCADENADO > 0);
});
