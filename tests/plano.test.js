import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLocal, estadisticasLocal, limitesCapacidad } from '../js/sim/local.js';
import {
  zonasDelLocal, reservadas, comprobarColocacion, analizarPlano, autocolocar, insertarObjeto,
} from '../js/sim/plano.js';
import { crearEstado } from '../js/sim/estado.js';
import { aplicarAccion, costeObjeto, valorVenta } from '../js/sim/acciones.js';
import { EPOCA_MS } from '../js/sim/tiempo.js';

/** Local con la sala vacía (solo cocina) para montar escenarios a mano. */
function localVacio() {
  const l = crearLocal('Prueba');
  l.plano.objetos = l.plano.objetos.filter((o) => o.zona === 'cocina');
  return l;
}
function poner(l, tipo, zona, x, y, rot = 0) {
  const fallo = comprobarColocacion(l, tipo, zona, x, y, rot);
  assert.equal(fallo, null, `${tipo} en ${x},${y}: ${fallo}`);
  return insertarObjeto(l, tipo, zona, x, y, rot);
}

test('el local inicial: sala 6×4, cocina 6×2, sin terraza, 2 mesas accesibles', () => {
  const l = crearLocal('A');
  const z = zonasDelLocal(l);
  assert.deepEqual(z, { cocina: { ancho: 6, alto: 2 }, sala: { ancho: 6, alto: 4 }, terraza: { ancho: 6, alto: 0 } });
  const a = analizarPlano(l);
  assert.equal(a.plazas, 4);
  assert.equal(a.sinAcceso, 0);
  assert.equal(a.fogones, 1);
  assert.equal(a.fregaderos, 1);
});

test('no se puede colocar fuera, encima de otro, en casillas reservadas ni en otra zona', () => {
  const l = localVacio();
  const z = zonasDelLocal(l);
  const [puerta, pase] = reservadas(z).sala;
  assert.match(comprobarColocacion(l, 'mesa_4', 'sala', 5, 0, 0), /cabe/); // 2 de ancho desde la última columna
  assert.match(comprobarColocacion(l, 'mesa_2', 'sala', -1, 0, 0), /cabe/);
  assert.match(comprobarColocacion(l, 'mesa_2', 'sala', puerta.x, puerta.y, 0), /libre/);
  assert.match(comprobarColocacion(l, 'mesa_2', 'sala', pase.x, pase.y, 0), /libre/);
  assert.match(comprobarColocacion(l, 'fogon', 'sala', 2, 2, 0), /cocina/);
  assert.match(comprobarColocacion(l, 'mesa_terraza', 'terraza', 0, 0, 0), /terraza/);
  assert.match(comprobarColocacion(l, 'mesa_2', 'sala', 1.5, 0, 0), /válida/);
  poner(l, 'mesa_4', 'sala', 1, 1);
  assert.match(comprobarColocacion(l, 'mesa_2', 'sala', 2, 1, 0), /hay algo/);
  assert.equal(comprobarColocacion(l, 'mesa_4', 'sala', 1, 2, 0), null);
  // Girada ocupa 1×2.
  assert.equal(comprobarColocacion(l, 'mesa_4', 'sala', 5, 0, 1), null);
});

test('una mesa encerrada no tiene acceso y no cuenta', () => {
  const l = localVacio();
  // Mesa en la esquina superior derecha (5,0) encerrada por plantas en (4,0) y (5,1).
  const mesa = poner(l, 'mesa_2', 'sala', 5, 0);
  poner(l, 'planta', 'sala', 4, 0);
  poner(l, 'planta', 'sala', 5, 1);
  const a = analizarPlano(l);
  assert.equal(a.mesas.find((m) => m.uid === mesa).usable, false);
  assert.equal(a.sinAcceso, 1);
  assert.equal(a.plazas, 0);
});

test('una pared de mesas que corta la sala deja sin acceso lo de detrás', () => {
  const l = localVacio();
  // Fila 1 completa de mesas para dos: separa el pase (0,0) de la puerta (4,3).
  for (let x = 0; x < 6; x++) poner(l, 'mesa_2', 'sala', x, 1);
  const a = analizarPlano(l);
  // Las mesas de la fila 1 se alcanzan desde la puerta pero no desde el pase: los camareros no llegan.
  assert.equal(a.plazas, 0);
  assert.equal(a.sinAcceso, 6);
});

test('alejar las mesas del pase reduce la capacidad de los camareros', () => {
  const cerca = localVacio();
  poner(cerca, 'mesa_2', 'sala', 1, 1);
  const lejos = localVacio();
  lejos.niveles.ampliacion = 7; // 14 × 7
  poner(lejos, 'mesa_2', 'sala', 13, 0);
  const dc = analizarPlano(cerca).distanciaMedia;
  const dl = analizarPlano(lejos).distanciaMedia;
  assert.ok(dl > dc, `${dl} > ${dc}`);
  assert.ok(limitesCapacidad(lejos).sala < limitesCapacidad(cerca).sala);
});

test('llenar la sala de mesas baja el ambiente (agobio)', () => {
  const holgado = localVacio();
  poner(holgado, 'mesa_2', 'sala', 1, 1);
  const lleno = localVacio();
  for (const [x, y] of [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [1, 3], [2, 3], [3, 3], [5, 3], [1, 0], [2, 0], [3, 0]]) {
    poner(lleno, 'mesa_2', 'sala', x, y);
  }
  const a = analizarPlano(lleno);
  assert.ok(a.densidad > 0.5, `densidad ${a.densidad}`);
  assert.ok(a.agobio < 1);
  assert.ok(estadisticasLocal(lleno).ambiente < estadisticasLocal(holgado).ambiente);
});

test('ampliar el local conserva los objetos y da más sitio', () => {
  const l = crearLocal('A');
  const antes = structuredClone(l.plano.objetos);
  l.niveles.ampliacion = 3;
  assert.deepEqual(l.plano.objetos, antes);
  assert.deepEqual(zonasDelLocal(l).sala, { ancho: 10, alto: 5 });
  assert.equal(analizarPlano(l).sinAcceso, 0);
});

test('la terraza: mesas fuera, accesibles por la entrada', () => {
  const l = crearLocal('A');
  l.niveles.terraza = 2;
  const m = poner(l, 'mesa_terraza', 'terraza', 0, 0);
  const a = analizarPlano(l);
  const mesa = a.mesas.find((x) => x.uid === m);
  assert.equal(mesa.usable, true);
  assert.equal(a.plazas, 8);
  assert.equal(a.plazasSala, 4); // la terraza no agobia la sala
});

test('autocolocar encuentra sitio sin dejar mesas sin acceso', () => {
  const l = crearLocal('A');
  let colocadas = 0;
  for (let i = 0; i < 20; i++) {
    const p = autocolocar(l, 'mesa_2');
    if (!p) break;
    insertarObjeto(l, 'mesa_2', p.zona, p.x, p.y, p.rot);
    colocadas++;
    assert.equal(analizarPlano(l).sinAcceso, 0);
  }
  assert.ok(colocadas >= 3, `colocadas ${colocadas}`);
});

test('comprar y colocar un objeto: coste creciente, almacén, mover, guardar y vender', () => {
  let e = crearEstado({ semilla: 1, nombre: 'P', ahoraMs: EPOCA_MS });
  e.locales[0].dinero = 1e6;
  const precio1 = costeObjeto('mesa_4', 0);
  let r = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: 'mesa_4', posicion: { zona: 'sala', x: 1, y: 2, rot: 0 } });
  assert.equal(r.ok, true, r.error);
  e = r.estado;
  assert.equal(e.locales[0].dinero, 1e6 - precio1);
  assert.equal(e.locales[0].poseidos.mesa_4, 1);
  assert.ok(costeObjeto('mesa_4', 1) > precio1);
  // Comprar en un sitio ocupado no cobra nada.
  r = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: 'mesa_2', posicion: { zona: 'sala', x: 1, y: 2, rot: 0 } });
  assert.equal(r.ok, false);
  // Comprar sin posición va al almacén.
  r = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: 'planta' });
  e = r.estado;
  assert.equal(e.locales[0].almacen.planta, 1);
  r = aplicarAccion(e, { tipo: 'colocarObjeto', objeto: 'planta', zona: 'sala', x: 0, y: 3, rot: 0 });
  assert.equal(r.ok, true, r.error);
  e = r.estado;
  assert.equal(e.locales[0].almacen.planta, undefined);
  // Mover y girar la mesa.
  const uid = e.locales[0].plano.objetos.find((o) => o.tipo === 'mesa_4').uid;
  r = aplicarAccion(e, { tipo: 'moverObjeto', uid, x: 0, y: 1, rot: 1 });
  assert.equal(r.ok, true, r.error);
  e = r.estado;
  // Guardar y vender: devuelve la mitad.
  e = aplicarAccion(e, { tipo: 'guardarObjeto', uid }).estado;
  assert.equal(e.locales[0].almacen.mesa_4, 1);
  const dinero = e.locales[0].dinero;
  r = aplicarAccion(e, { tipo: 'venderObjeto', objeto: 'mesa_4' });
  assert.equal(r.ok, true);
  assert.equal(r.estado.locales[0].dinero, dinero + Math.floor(precio1 / 2));
  assert.equal(valorVenta('mesa_4', 1), Math.floor(precio1 / 2));
  assert.equal(aplicarAccion(r.estado, { tipo: 'venderObjeto', objeto: 'mesa_4' }).ok, false);
  assert.equal(aplicarAccion(e, { tipo: 'guardarObjeto', uid: 12345 }).ok, false);
});

test('al ampliar, la puerta nunca queda tapada por un objeto', () => {
  const l = crearLocal('A');
  for (let i = 0; i < 6; i++) {
    const p = autocolocar(l, 'mesa_2');
    if (p) insertarObjeto(l, 'mesa_2', p.zona, p.x, p.y, p.rot);
  }
  for (let n = 1; n <= 8; n++) {
    l.niveles.ampliacion = n;
    const a = analizarPlano(l);
    assert.equal(a.sinAcceso, 0, `ampliación ${n}`);
    assert.ok(a.plazas > 0);
  }
});
