import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLAVE_TUTORIAL, PASOS, partidaAvanzada, leerProgreso, guardarProgreso, progresoInicial, progresoNuevo, calcularProgreso, enCurso,
  CLIENTES_PARTIDA_AVANZADA,
} from '../js/ui/tutorial.js';
import { crearEstado } from '../js/sim/estado.js';
import { insertarObjeto, autocolocar } from '../js/sim/plano.js';
import { EPOCA_MS } from '../js/sim/tiempo.js';
import { T } from '../js/textos.js';

const nuevo = () => crearEstado({ semilla: 3, nombre: 'Casa Lola', ahoraMs: EPOCA_MS + 1e6 });
const mio = (e) => e.locales[e.jugador];
function almacenFalso(inicial = {}) {
  const datos = { ...inicial };
  return {
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => { datos[k] = String(v); },
    datos,
  };
}

test('la clave de guardado del tutorial es estable y cada paso tiene sus textos', () => {
  assert.equal(CLAVE_TUTORIAL, 'la-calle:tutorial');
  assert.deepEqual(PASOS.map((p) => p.id), ['mesa', 'carta', 'camarero', 'fachada', 'misiones', 'calle']);
  for (const p of PASOS) assert.ok(T.tutorial.pasos[p.id].titulo && T.tutorial.pasos[p.id].texto, p.id);
});

test('una partida nueva empieza en el paso 0 y no avanza sin hacer nada', () => {
  const e = nuevo();
  assert.equal(partidaAvanzada(e), false);
  const p = calcularProgreso(progresoNuevo(), e, null);
  assert.deepEqual(p, { paso: 0, saltado: false, completado: false });
});

test('cada paso se detecta leyendo el estado', () => {
  const e = nuevo();
  const l = mio(e);
  const p0 = progresoNuevo();
  // 1. colocar una mesa
  const sitio = autocolocar(l, 'mesa_2');
  insertarObjeto(l, 'mesa_2', sitio.zona, sitio.x, sitio.y, sitio.rot);
  let p = calcularProgreso(p0, e, null);
  assert.equal(p.paso, 1);
  // 2. cambiar un precio
  const plato = Object.keys(l.platos).find((id) => l.platos[id].desbloqueado);
  l.platos[plato].precio += 10;
  p = calcularProgreso(p, e, null);
  assert.equal(p.paso, 2);
  // 3. camarero
  l.niveles.camarero = 1;
  p = calcularProgreso(p, e, null);
  assert.equal(p.paso, 3);
  // 4. fachada
  l.niveles.toldo = 1;
  p = calcularProgreso(p, e, null);
  assert.equal(p.paso, 4);
  // 5. misiones: hay que tener la pestaña abierta; otra pestaña no vale
  assert.equal(calcularProgreso(p, e, 'local').paso, 4);
  p = calcularProgreso(p, e, 'misiones');
  assert.equal(p.paso, 5);
  // 6. calle (o amigos) y fin
  p = calcularProgreso(p, e, 'calle');
  assert.equal(p.paso, PASOS.length);
  assert.equal(p.completado, true);
  assert.equal(enCurso(p), false);
});

test('investigar una receta también cuenta como ajustar la carta', () => {
  const e = nuevo();
  const l = mio(e);
  const bloqueado = Object.keys(l.platos).find((id) => !l.platos[id].desbloqueado);
  l.platos[bloqueado].desbloqueado = true;
  assert.equal(calcularProgreso({ ...progresoNuevo(), paso: 1 }, e, null).paso, 2);
});

test('los pasos ya hechos se saltan en cadena, pero un paso sin hacer detiene el avance', () => {
  const e = nuevo();
  mio(e).niveles.camarero = 1;
  mio(e).niveles.rotulo = 1;
  // Falta la mesa: no avanza aunque el camarero y la fachada estén hechos.
  assert.equal(calcularProgreso(progresoNuevo(), e, null).paso, 0);
  const sitio = autocolocar(mio(e), 'mesa_2');
  insertarObjeto(mio(e), 'mesa_2', sitio.zona, sitio.x, sitio.y, sitio.rot);
  mio(e).platos[Object.keys(mio(e).platos).find((id) => mio(e).platos[id].desbloqueado)].precio += 10;
  assert.equal(calcularProgreso(progresoNuevo(), e, null).paso, 4); // hasta «misiones»
});

test('saltado o completado no avanzan más', () => {
  const e = nuevo();
  mio(e).niveles.camarero = 1;
  const saltado = { paso: 0, saltado: true, completado: false };
  assert.deepEqual(calcularProgreso(saltado, e, 'misiones'), saltado);
});

test('en el repaso los pasos de estado se pasan a mano, los de mirar una pestaña no', () => {
  const e = nuevo();
  mio(e).niveles.camarero = 1;
  const repaso = { ...progresoNuevo(), repaso: true };
  assert.equal(calcularProgreso(repaso, e, null).paso, 0);
  assert.equal(calcularProgreso({ ...repaso, paso: 4 }, e, 'misiones').paso, 5);
});

test('una partida avanzada no ve el tutorial al actualizar', () => {
  const a = nuevo();
  mio(a).stats.clientesTotales = CLIENTES_PARTIDA_AVANZADA + 1;
  const b = nuevo();
  mio(b).niveles.camarero = 1;
  const c = nuevo();
  mio(c).categoria = 1;
  for (const e of [a, b, c]) {
    assert.equal(partidaAvanzada(e), true);
    const p = progresoInicial(almacenFalso(), e);
    assert.equal(p.completado, true);
    assert.equal(enCurso(p), false);
  }
  assert.equal(enCurso(progresoInicial(almacenFalso(), nuevo())), true);
});

test('el progreso guardado manda y un guardado dañado se ignora', () => {
  const a = almacenFalso();
  guardarProgreso(a, { paso: 3, saltado: false, completado: false });
  assert.deepEqual(leerProgreso(a), { paso: 3, saltado: false, completado: false, oculto: false, repaso: false });
  assert.equal(progresoInicial(a, nuevo()).paso, 3);
  assert.equal(leerProgreso(almacenFalso({ [CLAVE_TUTORIAL]: '{roto' })), null);
  assert.equal(leerProgreso(almacenFalso({ [CLAVE_TUTORIAL]: 'null' })), null);
  assert.equal(leerProgreso(almacenFalso({ [CLAVE_TUTORIAL]: '{"paso":99}' })).paso, PASOS.length);
  const roto = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('lleno'); } };
  assert.equal(leerProgreso(roto), null);
  assert.doesNotThrow(() => guardarProgreso(roto, progresoNuevo()));
});
