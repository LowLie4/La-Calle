// 3D y sonido del comercio (C4 de docs/comercio.md): los modelos de cada mueble (con su presupuesto de triángulos y el género que
// sigue al llenado), el ambiente de cada categoría, el servicio de la tienda (clientes, cajeros y reponedores) y que los caminos
// del restaurante siguen igual tras sacarlos a caminos.js. Sin navegador: un `document` falso da lienzos que aceptan todo, así que
// no se comprueba cómo se ve, solo que se construye, se anima y se libera sin errores ni números raros.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const contexto2d = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => contexto2d }) };

const { crearLocal } = await import('../js/sim/local.js');
const { statsIniciales } = await import('../js/sim/estado.js');
const { zonasDelLocal, analizarPlano, autocolocar, insertarObjeto } = await import('../js/sim/plano.js');
const { LINEA_COMERCIO } = await import('../js/sim/datos/prestigio.js');
const { OBJETOS_COMERCIO } = await import('../js/sim/datos/comercio/objetos.js');
const { crearPrng } = await import('../js/sim/prng.js');
const modelos = await import('../js/ui/interior3d/modelos.js');
const comercio3d = await import('../js/ui/interior3d/modelosComercio.js');
const { construirAmbienteComercio, AMBIENTES_TIENDA } = await import('../js/ui/interior3d/ambienteComercio.js');
const { crearPersonaje, animarPose, animarAndar, animarQuieto } = await import('../js/ui/interior3d/personajes.js');
const { crearServicioTienda, llenadoDe, aforoVisual, UMBRAL_POCO_GENERO } = await import('../js/ui/servicioTienda.js');
const { crearCaminos } = await import('../js/ui/caminos.js');
const servicioRestaurante = await import('../js/ui/servicio.js');

const IDS = Object.keys(OBJETOS_COMERCIO);

function tienda(categoria = 0, tipos = ['estanteria', 'nevera', 'expositor_fresco', 'caja', 'estanteria']) {
  const l = crearLocal('Tienda', categoria, LINEA_COMERCIO);
  l.stats = statsIniciales(0);
  for (const t of tipos) {
    const p = autocolocar(l, t);
    if (p) insertarObjeto(l, t, p.zona, p.x, p.y, p.rot);
  }
  return l;
}

test('cada mueble del comercio tiene modelo y cabe en el presupuesto de triángulos', () => {
  for (const tipo of IDS) {
    for (const calidad of ['baja', 'media', 'alta']) {
      const r = modelos.construirObjeto(tipo, { calidad, llenado: 1, uid: 3 });
      assert.ok(r.grupo instanceof THREE.Group, tipo);
      assert.ok(comercio3d.esMuebleComercio(tipo), tipo);
      assert.ok(r.triangulos > 0 && r.triangulos <= comercio3d.PRESUPUESTO_TRIANGULOS, `${tipo} (${calidad}): ${r.triangulos} triángulos sin género`);
      assert.deepEqual(r.asientos, []);
      assert.equal(r.alturaMesa, null);
      r.dispose();
    }
  }
});

test('los muebles del restaurante no se tocan: construirObjeto sigue dando sus asientos', () => {
  const r = modelos.construirObjeto('mesa_2', { estilo: 'taberna' });
  assert.equal(r.asientos.length, 2);
  assert.equal(r.genero, undefined);
  assert.equal(comercio3d.esMuebleComercio('mesa_2'), false);
});

test('el género es una malla instanciada cuyo count sigue al llenado, sin reconstruir', () => {
  for (const tipo of IDS) {
    const r = modelos.construirObjeto(tipo, { calidad: 'media', llenado: 1, uid: 7 });
    if (!r.genero) { assert.equal(typeof r.fijarLlenado, 'function', tipo); continue; }
    assert.ok(r.genero.isInstancedMesh, tipo);
    const max = r.genero.userData.maximo;
    assert.equal(r.genero.count, max, tipo);
    r.fijarLlenado(0);
    assert.equal(r.genero.count, 0, tipo);
    r.fijarLlenado(0.5);
    assert.equal(r.genero.count, Math.round(max * 0.5), tipo);
    r.fijarLlenado(7); // fuera de rango: se queda en lleno
    assert.equal(r.genero.count, max, tipo);
    r.dispose();
  }
});

test('con la calidad baja se ve un tercio del género', () => {
  const media = modelos.construirObjeto('estanteria', { calidad: 'media', llenado: 1 });
  const baja = modelos.construirObjeto('estanteria', { calidad: 'baja', llenado: 1 });
  assert.ok(baja.genero.userData.maximo <= Math.ceil(media.genero.userData.maximo / 3) + 1);
  assert.ok(baja.genero.userData.maximo < media.genero.userData.maximo);
});

test('las cajas tienen indicador de si están atendidas y no fallan al cambiarlo', () => {
  const caja = modelos.construirObjeto('caja', { atendida: false });
  assert.equal(caja.esCaja, true);
  caja.fijarAtendida(true);
  caja.fijarAtendida(false);
  const auto = modelos.construirObjeto('caja_auto', {});
  auto.fijarAtendida(false);
});

test('la plantilla se comparte: dos muebles iguales usan la misma geometría', () => {
  const a = modelos.construirObjeto('gondola', { calidad: 'media', uid: 1 });
  const b = modelos.construirObjeto('gondola', { calidad: 'media', uid: 2 });
  const geometrias = (r) => { const s = new Set(); r.grupo.traverse((o) => { if (o.geometry && !o.isInstancedMesh) s.add(o.geometry); }); return s; };
  const ga = geometrias(a), gb = geometrias(b);
  assert.ok(ga.size > 0);
  for (const g of ga) assert.ok(gb.has(g), 'cada pieza fundida es la misma geometría');
});

test('los objetos que llevan clientes y personal se construyen', () => {
  for (const f of [comercio3d.crearCarro, comercio3d.crearCesta, comercio3d.crearBolsa, comercio3d.crearCajaCarton]) {
    const o = f();
    assert.ok(o.isObject3D);
    assert.ok(comercio3d.contarTriangulos(o) > 0);
  }
});

test('el ambiente de cada categoría se construye y se libera', () => {
  assert.equal(AMBIENTES_TIENDA.length, 4);
  for (let cat = 0; cat < 4; cat++) {
    for (const calidad of ['baja', 'media']) {
      const grupo = new THREE.Group();
      const desechables = [];
      const mat = (o) => { const m = new THREE.MeshStandardMaterial(o); desechables.push(m); return m; };
      construirAmbienteComercio(cat, {
        grupo, desechables, mat, W: 8, zSala0: 3, zSala1: 8, xPuerta: 4, cortada: { izq: false, der: true, fre: false },
        altoMuro: 1.5, altoCorte: 0.16, calidad, secciones: [{ seccion: 'basicos', x: 2, z: 4 }, { seccion: 'bebidas', x: 5, z: 4 }],
      });
      assert.ok(grupo.children.length > 0, `categoría ${cat}`);
      grupo.traverse((o) => {
        if (![o.position.x, o.position.y, o.position.z].every(Number.isFinite)) assert.fail('posición no finita');
      });
      for (const d of desechables) d.dispose();
    }
  }
});

test('cajero y reponedor existen (chibi de código) con sus poses', () => {
  for (const tipo of ['cajero', 'reponedor']) {
    const p = crearPersonaje(tipo, 5);
    for (const pose of ['escanear', 'buscar', 'colocar', 'empujar']) animarPose(p, pose, 1.3);
    animarAndar(p, 1); animarQuieto(p, 1);
    for (const o of [p.userData.cuerpo, p.userData.cabeza]) assert.ok(Number.isFinite(o.rotation.x));
  }
  assert.ok(crearPersonaje('reponedor', 1).userData.bandeja, 'el reponedor lleva una caja');
  assert.equal(crearPersonaje('reponedor', 1).userData.bandeja.visible, false, 'y empieza con las manos libres');
});

function simular(local, { segundos = 120, ocupacion = 1, cajeros = 2, reponedores = 2, maxClientes = 28, semilla = 5 } = {}) {
  const s = crearServicioTienda({ aleatorio: crearPrng(semilla) });
  const zonas = zonasDelLocal(local);
  const analisis = analizarPlano(local);
  const cuenta = {};
  let maxDentro = 0, colaMax = 0;
  const poses = new Set();
  let estado = null;
  for (let t = 0; t < segundos; t += 0.05) {
    estado = s.actualizar({ local, zonas, analisis, ocupacion, cajeros, reponedores, maxClientes }, 0.05);
    for (const e of estado.eventos) cuenta[e.tipo] = (cuenta[e.tipo] ?? 0) + 1;
    maxDentro = Math.max(maxDentro, estado.clientes.length);
    for (const c of estado.clientes) {
      assert.ok([c.x, c.y, c.dx, c.dy].every(Number.isFinite), 'cliente con números raros');
      if (c.pose) poses.add(c.pose);
    }
    for (const r of estado.reponedores) {
      assert.ok([r.x, r.y].every(Number.isFinite), 'reponedor con números raros');
      if (r.pose) poses.add(`r:${r.pose}`);
    }
    for (const [, k] of estado.cajas) colaMax = Math.max(colaMax, k.cola);
  }
  return { estado, cuenta, maxDentro, colaMax, poses };
}

test('el servicio de la tienda: entran, miran, pagan y se van; cobra la caja con sus artículos', () => {
  const l = tienda(0);
  l.existencias = { basicos: 100, bebidas: 60, frescos: 80, congelados: 0, hogar: 0, bazar: 0 };
  const { cuenta, poses, maxDentro } = simular(l);
  assert.ok(cuenta.entra > 5, `entradas ${cuenta.entra}`);
  assert.ok(cuenta.pago > 3, `pagos ${cuenta.pago}`);
  assert.ok(cuenta.escaner > 0);
  assert.ok(cuenta.reponer > 0, 'los reponedores colocan');
  assert.ok(poses.has('buscar'), 'estiran el brazo hacia la balda');
  assert.ok(poses.has('r:colocar'));
  assert.ok(maxDentro >= 1);
});

test('el evento de pago lleva la caja y los artículos', () => {
  const l = tienda(0);
  const s = crearServicioTienda({ aleatorio: crearPrng(3) });
  const zonas = zonasDelLocal(l), analisis = analizarPlano(l);
  const cajas = new Set(analisis.puestos.filter((p) => p.caja).map((p) => p.uid));
  let pagos = 0;
  for (let t = 0; t < 200; t += 0.05) {
    for (const e of s.actualizar({ local: l, zonas, analisis, ocupacion: 1, cajeros: 1, reponedores: 0 }, 0.05).eventos) {
      if (e.tipo !== 'pago') continue;
      pagos++;
      assert.ok(cajas.has(e.uid), 'paga en una caja');
      assert.ok(e.articulos >= 1 && e.articulos <= 4, `artículos ${e.articulos}`);
    }
  }
  assert.ok(pagos > 0);
});

test('sin clientes no entra nadie; con ocupación llena la calidad baja no pasa de 12', () => {
  const l = tienda(2);
  const vacio = simular(l, { ocupacion: 0, segundos: 30 });
  assert.equal(vacio.estado.clientes.length, 0);
  assert.equal(vacio.cuenta.entra ?? 0, 0);
  const baja = simular(l, { ocupacion: 1, maxClientes: 12, segundos: 150 });
  assert.ok(baja.maxDentro <= 12, `dentro como mucho ${baja.maxDentro}`);
  const mucha = simular(l, { ocupacion: 1, maxClientes: 48, segundos: 150 });
  assert.ok(mucha.maxDentro >= baja.maxDentro);
});

test('una sección vacía avisa con ❓ y los muebles con poco género piden «📦»', () => {
  const l = tienda(0);
  l.existencias = { basicos: 0, bebidas: 0, frescos: 0, congelados: 0, hogar: 0, bazar: 0 };
  const s = crearServicioTienda({ aleatorio: crearPrng(9) });
  const zonas = zonasDelLocal(l), analisis = analizarPlano(l);
  let aviso = false, cajon = 0;
  for (let t = 0; t < 120; t += 0.05) {
    const e = s.actualizar({ local: l, zonas, analisis, ocupacion: 1, cajeros: 1, reponedores: 0 }, 0.05);
    if (e.clientes.some((c) => c.aviso === '❓')) aviso = true;
    cajon = Math.max(cajon, e.avisos.length);
    if (e.eventos.some((x) => x.tipo === 'pago')) assert.fail('sin género nadie paga');
  }
  assert.ok(aviso, 'sale el ❓');
  assert.ok(cajon > 0, 'sale el 📦');
});

test('la cola de la caja nunca se atasca: nadie se queda parado en la cola mientras la caja trabaja', () => {
  // Fallo que se veía en el juego: quien iba andando a su hueco mientras el de delante pagaba llegaba a un hueco lejano y, al
  // quedar el primero, nadie le decía que avanzara: la caja se quedaba sin pagar y todos parados detrás.
  for (const [categoria, tipos] of [[0, ['estanteria', 'caja']], [0, ['estanteria', 'nevera', 'caja']], [2, ['estanteria', 'gondola', 'caja', 'caja']]]) {
    for (const semilla of [1, 2, 3]) {
      const l = tienda(categoria, tipos);
      l.existencias = { basicos: 150, bebidas: 80, frescos: 80, congelados: 40, hogar: 40, bazar: 40 };
      const s = crearServicioTienda({ aleatorio: crearPrng(semilla) });
      const zonas = zonasDelLocal(l), analisis = analizarPlano(l);
      const vistos = new Map();
      for (let t = 0; t < 300; t += 0.1) {
        const e = s.actualizar({ local: l, zonas, analisis, ocupacion: 1, cajeros: 1, reponedores: 0, maxClientes: 28 }, 0.1);
        for (const c of e.clientes) {
          const v = vistos.get(c.id);
          if (!v || v.estado !== c.estado || Math.abs(v.x - c.x) > 0.01 || Math.abs(v.y - c.y) > 0.01) vistos.set(c.id, { estado: c.estado, desde: t, x: c.x, y: c.y });
          else assert.ok(t - v.desde < 40, `cliente ${c.id} parado ${Math.round(t - v.desde)} s en «${c.estado}» (cat ${categoria}, semilla ${semilla})`);
        }
      }
    }
  }
});

test('el dueño también repone: con cero reponedores contratados se ve uno en la trastienda', () => {
  const l = tienda(0);
  l.existencias = { basicos: 10, bebidas: 10, frescos: 10, congelados: 0, hogar: 0, bazar: 0 };
  const { estado } = simular(l, { reponedores: 0, segundos: 20 });
  assert.equal(estado.reponedores.length, 1);
  const con = simular(l, { reponedores: 2, segundos: 20 });
  assert.equal(con.estado.reponedores.length, 3, 'el dueño y los dos contratados');
});

test('las colas se reparten entre varias cajas y los cajeros solo están en las atendidas', () => {
  const l = tienda(2, ['estanteria', 'nevera', 'gondola', 'caja', 'caja', 'caja_rapida']);
  l.existencias = { basicos: 150, bebidas: 80, frescos: 0, congelados: 0, hogar: 0, bazar: 0 };
  const sinCajero = simular(l, { cajeros: 0, segundos: 40 });
  assert.equal(sinCajero.estado.cajeros.length, 0);
  assert.equal(sinCajero.cuenta.pago ?? 0, 0, 'sin cajero no se cobra');
  const atendibles = analizarPlano(l).puestos.filter((p) => p.caja && p.caja !== 'auto' && p.usable).length;
  assert.ok(atendibles >= 1);
  const con = simular(l, { cajeros: 2, segundos: 150 });
  // Una caja arrinconada puede no tener sitio para su cajero: se ve al menos uno y nunca más que los atendidos.
  assert.ok(con.estado.cajeros.length >= 1 && con.estado.cajeros.length <= Math.min(2, atendibles));
  assert.ok((con.cuenta.pago ?? 0) > 0);
});

test('llenadoDe y aforoVisual: lo llenas que están las secciones y cuánta gente cabe', () => {
  const l = tienda(0);
  const analisis = analizarPlano(l);
  l.existencias = { basicos: 1e9, bebidas: 0, frescos: 0, congelados: 0, hogar: 0, bazar: 0 };
  const r = llenadoDe(l, analisis);
  assert.equal(r.porSeccion.basicos, 1);
  assert.ok(r.bajas.includes('bebidas'));
  assert.ok(!r.bajas.includes('basicos'));
  assert.ok(UMBRAL_POCO_GENERO > 0 && UMBRAL_POCO_GENERO < 0.5);
  assert.ok(aforoVisual(analisis, 12) <= 12 && aforoVisual(analisis, 12) >= 2);
});

test('los caminos del restaurante siguen donde estaban y los usa servicio.js', () => {
  const l = crearLocal('Bar');
  const zonas = zonasDelLocal(l);
  const c = crearCaminos(l, zonas);
  for (const k of ['paseAMesa', 'calleAMesa', 'esperas', 'pase']) assert.ok(k in c, k);
  assert.equal(servicioRestaurante.crearCaminos, crearCaminos);
  const s = servicioRestaurante.crearServicio({ aleatorio: crearPrng(7) });
  const analisis = analizarPlano(l);
  let entradas = 0;
  for (let t = 0; t < 60; t += 0.05) {
    entradas += s.actualizar({ local: l, zonas, analisis, ocupacion: 1, camareros: 1, cocineros: 1 }, 0.05).eventos.filter((e) => e.tipo === 'entra').length;
  }
  assert.ok(entradas > 0);
});
