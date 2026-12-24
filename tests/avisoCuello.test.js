import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLocal } from '../js/sim/local.js';
import { comprobarColocacion, insertarObjeto, analizarPlano } from '../js/sim/plano.js';
import { efectoDeColocar, textoAvisoCuello, PERDIDA_MINIMA } from '../js/ui/avisoCuello.js';
import { T } from '../js/textos.js';
import '../js/sim/negocios/index.js'; // los negocios registran sus cuentas de capacidad

/** Local ampliado, con la cocina de sobra y sin camareros: lo que frena es la sala (los camareros). */
function localDeSalaLenta() {
  const l = crearLocal('Prueba');
  l.niveles.ampliacion = 3;
  l.niveles.camarero = 0;
  for (let x = 0; x < 8; x++) {
    for (const t of ['fogon', 'fregadero']) {
      for (let y = 0; y < 3; y++) if (!comprobarColocacion(l, t, 'cocina', x, y, 0)) { insertarObjeto(l, t, 'cocina', x, y, 0); break; }
    }
  }
  l.niveles.cocinero = 6;
  l.niveles.friegaplatos = 6;
  for (const [x, y] of [[1, 0], [3, 0], [5, 0], [7, 0], [1, 2], [3, 2], [5, 2]]) {
    if (!comprobarColocacion(l, 'mesa_4', 'sala', x, y, 0)) insertarObjeto(l, 'mesa_4', 'sala', x, y, 0);
  }
  return l;
}

test('aviso de cuello: una mesa lejos del pase, con los camareros frenando, avisa de lo que se pierde', () => {
  const l = localDeSalaLenta();
  const ef = efectoDeColocar(l, { tipo: 'mesa_4', zona: 'sala', x: 7, y: 2, rot: 0 });
  assert.ok(ef, 'debería avisar');
  assert.equal(ef.parte, 'sala');
  assert.ok(ef.despues < ef.antes - PERDIDA_MINIMA);
  assert.ok(ef.distDespues > ef.distAntes);
  const texto = textoAvisoCuello(ef, T.limites);
  assert.match(texto, /Tus camareros ya frenan/);
  assert.match(texto, new RegExp(`de ${ef.antes.toFixed(1)} a ${ef.despues.toFixed(1)}`));
  assert.match(texto, /distancia media al pase/);
});

test('aviso de cuello: si la capacidad no baja, no avisa; y no toca el local', () => {
  const l = localDeSalaLenta();
  const antes = JSON.stringify(l.plano);
  const analisisAntes = analizarPlano(l);
  assert.equal(efectoDeColocar(l, { tipo: 'mesa_4', zona: 'sala', x: 8, y: 2, rot: 0 }), null);
  efectoDeColocar(l, { tipo: 'mesa_4', zona: 'sala', x: 7, y: 2, rot: 0 });
  assert.equal(JSON.stringify(l.plano), antes, 'el plano no cambia');
  assert.equal(analizarPlano(l), analisisAntes, 'la caché del local sigue siendo la de siempre');
  assert.equal(textoAvisoCuello(null, T.limites), '');
});

test('aviso de cuello: al mover una mesa que ya está puesta se compara con el local de ahora', () => {
  const l = localDeSalaLenta();
  const mesa = l.plano.objetos.find((o) => o.zona === 'sala' && o.tipo === 'mesa_4' && o.x === 5 && o.y === 2);
  assert.ok(mesa);
  const lejos = efectoDeColocar(l, { tipo: mesa.tipo, zona: 'sala', x: 8, y: 2, rot: 0, uid: mesa.uid });
  if (lejos) assert.ok(lejos.despues < lejos.antes);
  assert.equal(efectoDeColocar(l, { tipo: 'mesa_4', zona: 'sala', x: 1, y: 1, rot: 0, uid: 99999 }), null, 'un uid que no existe no avisa');
});

test('aviso de cuello: otra parte que frena se nombra, y un comercio no avisa', () => {
  const texto = textoAvisoCuello({ antes: 9.5, despues: 9.2, parte: 'cocina', distAntes: 6, distDespues: 6 }, T.limites);
  assert.match(texto, /Te frena: cocina/);
  assert.doesNotMatch(texto, /distancia media/);
  const tienda = crearLocal('Tienda', 0, 'comercio');
  assert.equal(efectoDeColocar(tienda, { tipo: 'estanteria', zona: 'sala', x: 1, y: 1, rot: 0 }), null);
});
