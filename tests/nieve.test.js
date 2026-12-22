// Nieve de Navidad de la calle en 3D: temporada, ciclo de nevadas y ajuste (solo la lógica pura de js/ui/calle3d/nieve.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enTemporadaNavidena, faseNevada, crearCiclo, duracionCiclo, crearNevadas, leerNieve, guardarNieve, CLAVE_NIEVE } from '../js/ui/calle3d/nieve.js';

// Generador determinista (mulberry32) para inyectar el azar.
function semilla(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('temporada: del 1 de diciembre al 6 de enero, ambos incluidos', () => {
  assert.equal(enTemporadaNavidena(new Date(2026, 11, 1)), true);
  assert.equal(enTemporadaNavidena(new Date(2026, 11, 25, 23, 59)), true);
  assert.equal(enTemporadaNavidena(new Date(2026, 11, 31)), true);
  assert.equal(enTemporadaNavidena(new Date(2027, 0, 1)), true); // fin de año: sigue la temporada
  assert.equal(enTemporadaNavidena(new Date(2027, 0, 6, 23, 59)), true);
  assert.equal(enTemporadaNavidena(new Date(2026, 10, 30)), false);
  assert.equal(enTemporadaNavidena(new Date(2027, 0, 7)), false);
  assert.equal(enTemporadaNavidena(new Date(2026, 6, 15)), false);
});

test('ciclo: duraciones e intensidad dentro de los rangos', () => {
  for (let s = 1; s <= 50; s++) {
    const c = crearCiclo(semilla(s));
    assert.ok(c.despejado >= 60 && c.despejado <= 180);
    assert.ok(c.subida >= 10 && c.subida <= 15);
    assert.ok(c.nieva >= 45 && c.nieva <= 120);
    assert.ok(c.amaina >= 10 && c.amaina <= 15);
    assert.ok(c.maximo >= 0.3 && c.maximo <= 1);
  }
  assert.deepEqual(crearCiclo(semilla(7)), crearCiclo(semilla(7)));
});

test('faseNevada: despejado, empieza, nieva, amaina y vuelve a despejar', () => {
  const c = { despejado: 100, subida: 10, nieva: 60, amaina: 10, maximo: 0.8 };
  assert.deepEqual(faseNevada(0, c), { fase: 'despejado', intensidad: 0 });
  assert.deepEqual(faseNevada(99.9, c), { fase: 'despejado', intensidad: 0 });
  const a = faseNevada(105, c);
  assert.equal(a.fase, 'empieza');
  assert.ok(a.intensidad > 0 && a.intensidad < 0.8);
  assert.ok(Math.abs(a.intensidad - 0.4) < 1e-9); // a mitad de la subida
  assert.deepEqual(faseNevada(110, c), { fase: 'nieva', intensidad: 0.8 });
  assert.deepEqual(faseNevada(169, c), { fase: 'nieva', intensidad: 0.8 });
  const b = faseNevada(175, c);
  assert.equal(b.fase, 'amaina');
  assert.ok(Math.abs(b.intensidad - 0.4) < 1e-9);
  assert.deepEqual(faseNevada(180, c), { fase: 'despejado', intensidad: 0 });
  assert.deepEqual(faseNevada(-5, c), { fase: 'despejado', intensidad: 0 });
});

test('faseNevada: la intensidad sube y baja sin saltos', () => {
  const c = crearCiclo(semilla(3));
  let previa = 0;
  for (let t = 0; t < duracionCiclo(c); t += 0.25) {
    const { intensidad } = faseNevada(t, c);
    assert.ok(intensidad >= 0 && intensidad <= c.maximo + 1e-9);
    assert.ok(Math.abs(intensidad - previa) < 0.1);
    previa = intensidad;
  }
});

test('nevadas: empieza en un punto cualquiera y encadena ciclos', () => {
  const fasesIniciales = new Set();
  for (let s = 1; s <= 60; s++) fasesIniciales.add(crearNevadas(semilla(s)).avanzar(0).fase);
  assert.ok(fasesIniciales.size > 1, 'no siempre empieza despejado');

  const n = crearNevadas(semilla(11));
  const vistas = new Set();
  for (let i = 0; i < 20000; i++) { // ~5,5 h de juego a 1 s
    const { fase, intensidad } = n.avanzar(1);
    vistas.add(fase);
    assert.ok(intensidad >= 0 && intensidad <= 1);
  }
  assert.deepEqual([...vistas].sort(), ['amaina', 'despejado', 'empieza', 'nieva']);
});

test('nevadas: forzar fija o apaga la nevada', () => {
  const n = crearNevadas(semilla(2));
  n.forzar(true);
  assert.deepEqual(n.avanzar(5), { fase: 'nieva', intensidad: 1 });
  n.forzar(false);
  assert.deepEqual(n.avanzar(5), { fase: 'despejado', intensidad: 0 });
  n.forzar(null);
  assert.ok(['despejado', 'empieza', 'nieva', 'amaina'].includes(n.avanzar(1).fase));
});

test('ajuste: sí por defecto, solo un «no» guardado la apaga', () => {
  const datos = new Map();
  const almacen = { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v) };
  assert.equal(CLAVE_NIEVE, 'la-calle:nieve');
  assert.equal(leerNieve(almacen), true);
  guardarNieve(almacen, false);
  assert.equal(datos.get('la-calle:nieve'), 'no');
  assert.equal(leerNieve(almacen), false);
  guardarNieve(almacen, true);
  assert.equal(datos.get('la-calle:nieve'), 'si');
  assert.equal(leerNieve(almacen), true);
  assert.equal(leerNieve(null), true);
});
