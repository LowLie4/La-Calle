// Mejoras gráficas del interior del local (0.40.5; docs/graficos-local.md): la lógica pura (qué reacción enseña un cliente, topes por
// calidad, reparto del cobro entre precio y propina, curva del plano de cámara y la foto del local) y que las piscinas de partículas
// respetan su tope y se liberan. Sin navegador: un `document` falso da lienzos que aceptan todo; no se comprueba cómo se ve.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const contexto2d = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => contexto2d }) };

const {
  presupuestoDe, TOPES_MAXIMOS, reaccionDePago, reaccionDeEspera, puedeReaccionar, formaDelGlobo, desglosePago, esPropinaAlta, textoMas,
  monedasDelCobro, zoomDelPlano, duracionPlano, pesoAlCancelar, PLANO, leerAjuste, guardarAjuste, CLAVE_EFECTOS, CLAVE_ZOOM_CELEBRACION,
  EMOJIS_REACCION, ESPERA_IMPACIENTE, ESPERA_ENFADADO,
} = await import('../js/ui/interior3d/graficosLocal.js');
const { crearSistema, crearParticulasLocal } = await import('../js/ui/interior3d/particulas.js');
const { localAMundo } = await import('../js/ui/interior3d/cocinaViva.js');
const { nombreArchivoFoto, disenoMarco, fechaLarga } = await import('../js/ui/fotoLocal.js');

// ---------- Presupuesto por calidad ----------
test('el presupuesto crece con la calidad y en baja lo nuevo es mínimo', () => {
  const baja = presupuestoDe('baja'), media = presupuestoDe('media'), alta = presupuestoDe('alta');
  for (const k of ['reacciones', 'textos', 'monedas', 'destellos', 'humo', 'chispas', 'celebracion']) {
    assert.ok(baja[k] <= media[k] && media[k] <= alta[k], `${k} no baja con la calidad`);
  }
  assert.equal(baja.humo + baja.chispas + baja.destellos + baja.celebracion, 0, 'en baja no hay partículas');
  assert.ok(baja.reacciones >= 1 && baja.monedas >= 1 && baja.textos >= 1, 'en baja se sigue viendo el cobro');
  assert.ok(alta.humo > 0 && alta.chispas > 0 && alta.destellos > 0 && alta.celebracion > 0);
});

test('ninguna calidad pasa del tope que se reserva una vez', () => {
  for (const c of ['baja', 'media', 'alta']) {
    const p = presupuestoDe(c);
    for (const k of ['destellos', 'humo', 'chispas', 'celebracion', 'monedas']) assert.ok(p[k] <= TOPES_MAXIMOS[k], `${c}.${k}`);
  }
  assert.deepEqual(presupuestoDe('alta').humo, TOPES_MAXIMOS.humo);
});

test('una calidad desconocida se trata como media', () => {
  assert.deepEqual(presupuestoDe('rara'), presupuestoDe('media'));
});

test('con los efectos apagados todo vale cero y con movimiento reducido no hay partículas, ni vuelo, ni zoom', () => {
  const no = presupuestoDe('alta', { activado: false });
  assert.equal(no.activo, false);
  for (const k of ['reacciones', 'textos', 'monedas', 'destellos', 'humo', 'chispas', 'celebracion']) assert.equal(no[k], 0, k);
  assert.equal(no.zoom, false);
  const quieto = presupuestoDe('alta', { movimientoReducido: true });
  assert.equal(quieto.activo, true);
  assert.equal(quieto.humo + quieto.chispas + quieto.destellos + quieto.celebracion + quieto.monedas, 0);
  assert.equal(quieto.zoom, false);
  assert.equal(quieto.movimiento, false);
  assert.ok(quieto.reacciones > 0 && quieto.textos > 0, 'los globos y el «+X» se siguen viendo, quietos');
  assert.equal(presupuestoDe('media', { zoom: false }).zoom, false);
  assert.equal(presupuestoDe('media').zoom, true);
});

// ---------- Ajustes ----------
test('los ajustes nuevos están en sí por defecto y solo un «no» los apaga', () => {
  const guardado = new Map();
  const almacen = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v) };
  assert.equal(leerAjuste(almacen, CLAVE_EFECTOS), true);
  guardarAjuste(almacen, CLAVE_EFECTOS, false);
  assert.equal(guardado.get('la-calle:efectos-local'), 'no');
  assert.equal(leerAjuste(almacen, CLAVE_EFECTOS), false);
  assert.equal(leerAjuste(almacen, CLAVE_ZOOM_CELEBRACION), true);
  guardarAjuste(almacen, CLAVE_ZOOM_CELEBRACION, false);
  assert.equal(guardado.get('la-calle:zoom-celebracion'), 'no');
  guardarAjuste(almacen, CLAVE_EFECTOS, true);
  assert.equal(leerAjuste(almacen, CLAVE_EFECTOS), true);
  const roto = { getItem() { throw new Error('sin acceso'); }, setItem() { throw new Error('sin espacio'); } };
  assert.equal(leerAjuste(roto, CLAVE_EFECTOS), true);
  assert.doesNotThrow(() => guardarAjuste(roto, CLAVE_EFECTOS, false));
  assert.equal(leerAjuste(null, CLAVE_EFECTOS), true);
});

// ---------- Reacciones ----------
test('la reacción de quien paga sale de su reseña real', () => {
  assert.equal(reaccionDePago({ estrellas: 5, causa: 'todoBien' }), 'amor');
  assert.equal(reaccionDePago({ estrellas: 5, causa: 'gracia' }), 'contento');
  assert.equal(reaccionDePago({ estrellas: 4, causa: 'todoBien' }), 'contento');
  assert.equal(reaccionDePago({ estrellas: 3 }), 'normal');
  assert.equal(reaccionDePago({ estrellas: 2, causa: 'espera' }), 'enfadado');
  assert.equal(reaccionDePago({ estrellas: 1, causa: 'precio' }), 'enfadado');
});

test('la reseña manda sobre la valoración media', () => {
  assert.equal(reaccionDePago({ estrellas: 1, valoracion: 5 }), 'enfadado');
  assert.equal(reaccionDePago({ estrellas: 5, causa: 'todoBien', valoracion: 1 }), 'amor');
});

test('sin reseña, la reacción sale de la valoración media del tramo, por tramos', () => {
  assert.equal(reaccionDePago({ valoracion: 5 }), 'contento');
  assert.equal(reaccionDePago({ valoracion: 3.8 }), 'contento');
  assert.equal(reaccionDePago({ valoracion: 3.79 }), 'normal');
  assert.equal(reaccionDePago({ valoracion: 2.8 }), 'normal');
  assert.equal(reaccionDePago({ valoracion: 2.79 }), 'enfadado');
  assert.equal(reaccionDePago({ valoracion: 1 }), 'enfadado');
});

test('sin ningún dato real no se inventa una reacción', () => {
  assert.equal(reaccionDePago(), null);
  assert.equal(reaccionDePago({}), null);
  assert.equal(reaccionDePago({ valoracion: 0 }), null);
  assert.equal(reaccionDePago({ valoracion: null, estrellas: null }), null);
  assert.equal(reaccionDePago({ valoracion: NaN }), null);
  assert.equal(reaccionDePago({ estrellas: undefined, causa: 'todoBien' }), null);
});

test('cada reacción tiene su emoji', () => {
  assert.deepEqual(Object.keys(EMOJIS_REACCION).sort(), ['amor', 'contento', 'enfadado', 'normal']);
  for (const tipo of ['amor', 'contento', 'normal', 'enfadado']) assert.ok(EMOJIS_REACCION[tipo].length > 0);
  for (const r of [reaccionDePago({ estrellas: 5, causa: 'todoBien' }), reaccionDePago({ valoracion: 3 }), reaccionDeEspera(60, 2)]) assert.ok(EMOJIS_REACCION[r]);
});

test('la impaciencia crece con la espera y solo se enfada si la valoración real también es mala', () => {
  assert.equal(reaccionDeEspera(0), null);
  assert.equal(reaccionDeEspera(ESPERA_IMPACIENTE - 0.1, 1), null);
  assert.equal(reaccionDeEspera(ESPERA_IMPACIENTE, 1), 'normal');
  assert.equal(reaccionDeEspera(ESPERA_ENFADADO - 0.1, 1), 'normal');
  assert.equal(reaccionDeEspera(ESPERA_ENFADADO, 3), 'enfadado');
  assert.equal(reaccionDeEspera(500, 4.19), 'enfadado');
  assert.equal(reaccionDeEspera(500, 4.2), 'normal', 'con un local que va de maravilla no se enfada nadie');
  assert.equal(reaccionDeEspera(500, 5), 'normal');
  assert.equal(reaccionDeEspera(500, null), 'normal', 'sin dato real, tampoco');
  assert.equal(reaccionDeEspera(500, 0), 'normal');
  assert.equal(reaccionDeEspera(NaN, 1), null);
});

test('hay una pausa mínima entre dos globos', () => {
  assert.equal(puedeReaccionar(null, 5), true);
  assert.equal(puedeReaccionar(undefined, 5), true);
  assert.equal(puedeReaccionar(5, 5.2), false);
  assert.equal(puedeReaccionar(5, 5.4), true);
  assert.equal(puedeReaccionar(5, 5.5, 1), false);
});

test('el globo nace con un pop, sube y se desvanece al final', () => {
  const nace = formaDelGlobo(0);
  assert.ok(Math.abs(nace.escala) < 1e-9, 'nace con tamaño casi cero');
  assert.equal(nace.opacidad, 1);
  let max = 0;
  for (let k = 0; k <= 1; k += 0.01) max = Math.max(max, formaDelGlobo(k).escala);
  assert.ok(max > 1.02 && max < 1.4, `sobreimpulso del pop: ${max}`);
  assert.ok(Math.abs(formaDelGlobo(0.5).escala - 1) < 1e-9);
  assert.ok(formaDelGlobo(0.5).subida > 0);
  assert.equal(formaDelGlobo(1).opacidad, 0);
  assert.ok(formaDelGlobo(0.85).opacidad > 0 && formaDelGlobo(0.85).opacidad < 1);
  assert.equal(formaDelGlobo(2).opacidad, 0, 'fuera de rango se queda en el final');
  assert.ok(Math.abs(formaDelGlobo(-1).escala) < 1e-9);
  assert.ok(Number.isFinite(formaDelGlobo(NaN).escala));
});

test('con movimiento reducido el globo no salta ni sube', () => {
  for (let k = 0; k <= 1; k += 0.05) {
    const f = formaDelGlobo(k, false);
    assert.ok(f.escala <= 1, 'sin sobreimpulso');
    assert.equal(f.subida, 0);
  }
  assert.equal(formaDelGlobo(0.5, false).escala, 1);
});

// ---------- Cobro y propina ----------
test('el cobro se reparte entre precio y propina', () => {
  assert.deepEqual(desglosePago(1250, 1), { total: 1250, base: 1250, propina: 0 });
  assert.deepEqual(desglosePago(1250, 1.25), { total: 1250, base: 1000, propina: 250 });
  assert.deepEqual(desglosePago(299, 1.05), { total: 299, base: 285, propina: 14 });
  const d = desglosePago(1234.6, 1.1);
  assert.equal(d.total, 1235);
  assert.equal(d.base + d.propina, d.total);
  assert.ok(Number.isInteger(d.base) && Number.isInteger(d.propina));
});

test('un multiplicador absurdo o sin propina no inventa propina', () => {
  for (const f of [undefined, null, NaN, 0, 1, 1.0004, 0.8, -3, Infinity]) {
    const d = desglosePago(500, f);
    if (f === Infinity) continue; // un infinito no es un factor: solo se pide que no se rompa
    assert.equal(d.propina, 0, `factor ${f}`);
    assert.equal(d.base, 500);
  }
  assert.deepEqual(desglosePago(-50, 1.2), { total: 0, base: 0, propina: 0 });
  assert.deepEqual(desglosePago('x', 1.2), { total: 0, base: 0, propina: 0 });
  assert.deepEqual(desglosePago(0, 1.5), { total: 0, base: 0, propina: 0 });
});

test('la propina alta es de un 20 % del cobro o de 2 monedas', () => {
  assert.equal(esPropinaAlta(0, 1000), false);
  assert.equal(esPropinaAlta(10, 1000), false);
  assert.equal(esPropinaAlta(199, 1000), false);
  assert.equal(esPropinaAlta(200, 5000), true);
  assert.equal(esPropinaAlta(100, 500), true);
  assert.equal(esPropinaAlta(99, 500), false);
  assert.equal(esPropinaAlta(5, 0), false);
  assert.equal(esPropinaAlta(NaN, 100), false);
  assert.equal(esPropinaAlta(-5, 100), false);
});

test('el «+X» flotante usa el formato de monedas del juego', () => {
  assert.equal(textoMas(299), '+2,99');
  assert.equal(textoMas(0), '+0,00');
  assert.equal(textoMas(5), '+0,05');
  assert.equal(textoMas(123456), '+1.234', 'a partir de 1.000 monedas no lleva céntimos');
  assert.equal(textoMas(-40), '+0,00');
  assert.equal(textoMas(299.4), '+2,99');
});

test('las monedas de un cobro: de 1 a 3 y una más con propina alta', () => {
  assert.equal(monedasDelCobro(1, false), 1);
  assert.equal(monedasDelCobro(2, false), 2);
  assert.equal(monedasDelCobro(4, false), 3);
  assert.equal(monedasDelCobro(40, false), 3);
  assert.equal(monedasDelCobro(1, true), 2);
  assert.equal(monedasDelCobro(40, true), 4);
  assert.equal(monedasDelCobro(0, false), 1);
  assert.equal(monedasDelCobro(undefined, false), 1);
  for (const p of [1, 2, 3, 6, 100]) assert.ok(monedasDelCobro(p, true) <= 4);
});

// ---------- Plano de cámara ----------
test('el plano de cámara entra, se mantiene y sale suavemente', () => {
  assert.equal(zoomDelPlano(0), 1);
  assert.equal(zoomDelPlano(-1), 1);
  assert.equal(zoomDelPlano(NaN), 1);
  assert.ok(zoomDelPlano(PLANO.entra / 2) > 1 && zoomDelPlano(PLANO.entra / 2) < PLANO.zoom);
  assert.equal(zoomDelPlano(PLANO.entra), PLANO.zoom);
  assert.equal(zoomDelPlano(PLANO.entra + PLANO.mantiene / 2), PLANO.zoom);
  assert.ok(zoomDelPlano(PLANO.entra + PLANO.mantiene + PLANO.sale / 2) < PLANO.zoom);
  assert.equal(zoomDelPlano(duracionPlano()), 1);
  assert.equal(zoomDelPlano(duracionPlano() + 10), 1);
  assert.equal(duracionPlano(), PLANO.entra + PLANO.mantiene + PLANO.sale);
  assert.ok(duracionPlano() < 5, 'es un plano breve');
});

test('el zoom del plano nunca baja de 1 ni pasa del máximo y sube y baja sin saltos', () => {
  let previo = 1;
  for (let t = 0; t <= duracionPlano() + 1; t += 0.01) {
    const z = zoomDelPlano(t);
    assert.ok(z >= 1 && z <= PLANO.zoom + 1e-12, `t=${t} z=${z}`);
    assert.ok(Math.abs(z - previo) < 0.02, `salto en t=${t}`);
    previo = z;
  }
});

test('al cancelar, la cámara vuelve en un momento', () => {
  assert.equal(pesoAlCancelar(0.8, 0), 0.8);
  assert.equal(pesoAlCancelar(0.8, -1), 0.8);
  assert.ok(pesoAlCancelar(0.8, 0.1) < 0.8 && pesoAlCancelar(0.8, 0.1) > 0);
  assert.equal(pesoAlCancelar(0.8, 0.35), 0);
  assert.equal(pesoAlCancelar(0.8, 5), 0);
  assert.equal(pesoAlCancelar(0, 0.1), 0);
});

// ---------- Partículas ----------
test('un sistema de partículas respeta su tope, no pasa de lo reservado y se vacía', () => {
  const s = crearSistema({ maximo: 10, diametro: 0.2 });
  assert.equal(s.objeto.visible, false);
  for (let i = 0; i < 25; i++) s.emitir({ x: 0, y: 0, z: 0, vida: 1 });
  assert.equal(s.vivas(), 10, 'no pasa de lo reservado');
  s.fijarTope(4);
  assert.equal(s.emitir({ x: 0, y: 0, z: 0, vida: 1 }), false, 'con 10 vivas y tope 4 no se emite');
  s.vaciar();
  assert.equal(s.vivas(), 0);
  for (let i = 0; i < 25; i++) s.emitir({ x: 0, y: 0, z: 0, vida: 1 });
  assert.equal(s.vivas(), 4, 'respeta el tope activo');
  s.fijarTope(0);
  assert.equal(s.vivas(), 0, 'con tope 0 se apaga');
  assert.equal(s.objeto.visible, false);
  assert.equal(s.emitir({ x: 0, y: 0, z: 0, vida: 1 }), false);
  s.dispose();
});

test('las partículas mueven, se apagan solas y no sacan números raros', () => {
  const s = crearSistema({ maximo: 6, gravedad: -2, arrastre: 0.5 });
  s.emitir({ x: 1, y: 1, z: 1, vx: 1, vy: 2, vz: -1, vida: 0.5 });
  s.emitir({ x: 0, y: 0, z: 0, vida: 2 });
  s.actualizar(0.25);
  assert.equal(s.vivas(), 2);
  const pos = s.objeto.geometry.attributes.position.array;
  assert.ok(pos[0] > 1 && pos[2] < 1, 'se ha movido');
  assert.ok([...pos].every(Number.isFinite));
  s.actualizar(0.3);
  assert.equal(s.vivas(), 1, 'la de vida corta se apaga');
  s.actualizar(2);
  assert.equal(s.vivas(), 0);
  assert.equal(s.objeto.visible, false);
  s.escalar(100);
  assert.ok(s.objeto.material.size >= 1 && s.objeto.material.size <= 96, 'el tamaño del punto se acota');
  s.escalar(100000);
  assert.ok(s.objeto.material.size <= 96);
  s.dispose();
});

test('los sistemas del local se cuelgan de la escena y se liberan', () => {
  const escena = new THREE.Scene();
  const p = crearParticulasLocal(escena, TOPES_MAXIMOS);
  assert.equal(escena.children.length, 3);
  p.chispas.fijarTope(presupuestoDe('media').chispas);
  p.humo.fijarTope(0);
  assert.equal(p.humo.emitir({ x: 0, y: 0, z: 0 }), false);
  assert.equal(p.chispas.emitir({ x: 0, y: 0, z: 0 }), true);
  p.actualizar(0.1, 120);
  assert.equal(p.info().chispas, 1);
  p.dispose();
  assert.equal(escena.children.length, 0);
});

test('el punto local de un mueble girado pasa al mundo como lo hace three', () => {
  const c = { x: 5, z: 2 };
  const a = localAMundo(c, 0, 0.3, -0.2);
  assert.ok(Math.abs(a.x - 5.3) < 1e-9 && Math.abs(a.z - 1.8) < 1e-9);
  const g = new THREE.Object3D();
  g.position.set(c.x, 0, c.z);
  for (const rot of [Math.PI / 2, Math.PI, 0.7]) {
    g.rotation.y = rot;
    g.updateMatrixWorld(true);
    const esperado = new THREE.Vector3(0.3, 0.5, -0.2).applyMatrix4(g.matrixWorld);
    const r = localAMundo(c, rot, 0.3, -0.2);
    assert.ok(Math.abs(r.x - esperado.x) < 1e-9 && Math.abs(r.z - esperado.z) < 1e-9, `rot ${rot}`);
  }
});

// ---------- Foto del local ----------
test('el nombre del archivo de la foto lleva el local y la fecha, sin acentos ni signos', () => {
  const f = new Date(2026, 11, 23, 10, 0, 0); // 23 de diciembre de 2026 (hora local)
  assert.equal(nombreArchivoFoto('El Rincón de la Esquina', f), 'la-calle-el-rincon-de-la-esquina-2026-12-23.png');
  assert.equal(nombreArchivoFoto('  ¡¡Bar   Ñandú!!  ', f), 'la-calle-bar-nandu-2026-12-23.png');
  assert.equal(nombreArchivoFoto('', f), 'la-calle-local-2026-12-23.png');
  assert.equal(nombreArchivoFoto(null, f), 'la-calle-local-2026-12-23.png');
  assert.equal(nombreArchivoFoto('???', new Date(2027, 0, 5)), 'la-calle-local-2027-01-05.png');
  assert.ok(nombreArchivoFoto('x'.repeat(200), f).length < 70, 'el nombre no se alarga sin fin');
  assert.match(nombreArchivoFoto('Bar', f), /^[a-z0-9.-]+$/);
});

test('la fecha de la postal sale en español', () => {
  assert.equal(fechaLarga(new Date(2026, 11, 23)), '23 de diciembre de 2026');
  assert.equal(fechaLarga(new Date(2027, 0, 1)), '1 de enero de 2027');
});

test('el marco de la postal rodea la foto y deja pie para el texto', () => {
  const d = disenoMarco(1600, 900);
  assert.equal(d.foto.ancho, 1600);
  assert.equal(d.foto.alto, 900);
  assert.equal(d.ancho, 1600 + d.margen * 2);
  assert.equal(d.alto, 900 + d.margen + d.pie.alto);
  assert.equal(d.foto.x, d.margen);
  assert.equal(d.foto.y, d.margen);
  assert.equal(d.pie.y, d.margen + 900);
  assert.ok(d.pie.alto > d.margen, 'el pie es más alto que el margen');
  assert.ok(d.fuenteNombre > d.fuenteFecha && d.fuenteFecha > 0 && d.fuenteLema > 0);
  const pequeña = disenoMarco(100, 60);
  assert.ok(pequeña.margen >= 8 && pequeña.pie.alto >= 40, 'mínimos legibles');
  const rara = disenoMarco(0, -5);
  assert.ok(rara.ancho > 0 && rara.alto > 0 && rara.foto.ancho === 1 && rara.foto.alto === 1);
});
